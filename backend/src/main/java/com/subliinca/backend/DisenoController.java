package com.subliinca.backend;

import com.subliinca.backend.service.CloudinaryService;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/disenos")
public class DisenoController {

    private static final long MAX_IMAGE_SIZE_BYTES = 15L * 1024 * 1024;
    private static final long MAX_IMAGE_PIXELS = 40_000_000L;
    private static final Set<String> ESTADOS_PERMITIDOS = Set.of(
            "En revisión",
            "Aprobado",
            "Listo para taller");
    private static final Map<String, String> MIME_BY_EXTENSION = Map.of(
            "jpg", "image/jpeg",
            "jpeg", "image/jpeg",
            "png", "image/png",
            "webp", "image/webp");
    private static final Map<String, String> CANONICAL_EXTENSION_BY_MIME = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp");

    private final DisenoRepository disenoRepository;
    private final CloudinaryService cloudinaryService;

    public DisenoController(
            DisenoRepository disenoRepository,
            CloudinaryService cloudinaryService) {
        this.disenoRepository = disenoRepository;
        this.cloudinaryService = cloudinaryService;
    }

    @GetMapping
    public List<Diseno> listarDisenos() {
        return disenoRepository.findAllByOrderByFechaCreacionDesc();
    }

    @GetMapping("/{id}")
    public Diseno obtenerDiseno(@PathVariable String id) {
        return buscarDiseno(id);
    }

    @PostMapping("/imagen")
    public String subirImagenDiseno(@RequestParam("imagen") MultipartFile imagen) throws IOException {
        validarImagen(imagen);
        return cloudinaryService.subirImagen(imagen, CloudinaryService.DISENOS_FOLDER);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Diseno crearDiseno(@RequestBody Map<String, Object> payload) throws IOException {
        Diseno diseno = new Diseno();
        String requestedId = leerTexto(payload != null ? payload.get("id") : null);
        if (requestedId != null && !requestedId.isBlank() && requestedId.length() <= 100
                && !disenoRepository.existsById(requestedId.trim())) {
            diseno.setId(requestedId.trim());
        } else {
            diseno.setId("dis-" + UUID.randomUUID());
        }
        aplicarPayload(diseno, payload, true);
        return disenoRepository.saveAndFlush(diseno);
    }

    @PutMapping("/{id}")
    public Diseno actualizarDiseno(
            @PathVariable String id,
            @RequestBody Map<String, Object> payload) throws IOException {
        Diseno existente = buscarDiseno(id);
        aplicarPayload(existente, payload, false);
        return disenoRepository.saveAndFlush(existente);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminarDiseno(@PathVariable String id) {
        if (!disenoRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el diseño solicitado.");
        }
        disenoRepository.deleteById(id);
    }

    private void aplicarPayload(Diseno destino, Map<String, Object> payload, boolean esNuevo) throws IOException {
        if (payload == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El cuerpo del diseño es obligatorio.");
        }

        String nombre = leerTexto(primeroNoNulo(payload, "nombre", "name"));
        if (nombre == null || nombre.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del diseño es obligatorio.");
        }
        String nombreLimpio = nombre.trim().replaceAll("\\s+", " ");
        if (nombreLimpio.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del diseño no puede superar 120 caracteres.");
        }
        destino.setNombre(nombreLimpio);

        String categoria = leerTexto(primeroNoNulo(payload, "categoria", "category"));
        String categoriaLimpia = (categoria == null || categoria.isBlank()) ? "General" : categoria.trim().replaceAll("\\s+", " ");
        if (categoriaLimpia.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La categoría no puede superar 60 caracteres.");
        }
        destino.setCategoria(categoriaLimpia);

        String estadoRaw = leerTexto(primeroNoNulo(payload, "estado", "status"));
        if (estadoRaw != null && !estadoRaw.isBlank()) {
            String estadoTrim = estadoRaw.trim();
            destino.setEstado(ESTADOS_PERMITIDOS.contains(estadoTrim) ? estadoTrim : "En revisión");
        } else if (esNuevo) {
            destino.setEstado("En revisión");
        }

        if (payload.containsKey("productoId") || payload.containsKey("productId") || esNuevo) {
            String prodId = leerTexto(primeroNoNulo(payload, "productoId", "productId"));
            destino.setProductoId(limitar(prodId, 60));
        }
        if (payload.containsKey("productoNombre") || payload.containsKey("productName") || esNuevo) {
            String prodNombre = leerTexto(primeroNoNulo(payload, "productoNombre", "productName"));
            destino.setProductoNombre(limitar(prodNombre, 160));
        }

        if (payload.containsKey("imagenUrl") || payload.containsKey("imagen") || payload.containsKey("image") || esNuevo) {
            String rawImagen = leerTexto(primeroNoNulo(payload, "imagenUrl", "imagen", "image"));
            destino.setImagenUrl(procesarImagenParaAlmacenamiento(rawImagen));
        }

        if (payload.containsKey("enlaceExterno") || payload.containsKey("externalUrl") || esNuevo) {
            String rawEnlace = leerTexto(primeroNoNulo(payload, "enlaceExterno", "externalUrl"));
            destino.setEnlaceExterno(sanitizarEnlaceExterno(rawEnlace));
        }

        if (payload.containsKey("notas") || payload.containsKey("notes") || esNuevo) {
            String notas = leerTexto(primeroNoNulo(payload, "notas", "notes"));
            destino.setNotas(limitar(notas, 500));
        }

        if (esNuevo) {
            String fechaRaw = leerTexto(primeroNoNulo(payload, "fechaCreacion", "createdAt"));
            Instant fecha = parsearInstant(fechaRaw);
            destino.setFechaCreacion(fecha != null ? fecha : Instant.now());
            destino.setFechaActualizacion(Instant.now());
        } else {
            destino.setFechaActualizacion(Instant.now());
        }
    }

    private String procesarImagenParaAlmacenamiento(String valor) throws IOException {
        if (valor == null) {
            return "";
        }
        String trimmed = valor.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.startsWith("blob:")) {
            return "";
        }
        if (lower.equals("assets/studio/regalo.svg") || lower.equals("/assets/studio/regalo.svg")) {
            return "";
        }
        if (lower.startsWith("data:image/")) {
            return cloudinaryService.subirImagenDataUrl(trimmed, CloudinaryService.DISENOS_FOLDER);
        }
        if (lower.startsWith("https://") || lower.startsWith("http://")) {
            return limitar(trimmed, 1000);
        }
        return "";
    }

    private String sanitizarEnlaceExterno(String valor) {
        if (valor == null || valor.isBlank()) {
            return "";
        }
        String trimmed = valor.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.startsWith("https://") || lower.startsWith("http://")) {
            return limitar(trimmed, 1000);
        }
        return "";
    }

    private Object primeroNoNulo(Map<String, Object> payload, String... keys) {
        for (String key : keys) {
            if (payload.containsKey(key) && payload.get(key) != null) {
                return payload.get(key);
            }
        }
        return null;
    }

    private String leerTexto(Object valor) {
        if (valor == null) {
            return null;
        }
        return String.valueOf(valor);
    }

    private String limitar(String valor, int maxLength) {
        if (valor == null) {
            return "";
        }
        String trimmed = valor.trim();
        return trimmed.length() > maxLength ? trimmed.substring(0, maxLength) : trimmed;
    }

    private Instant parsearInstant(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        try {
            return Instant.parse(valor.trim());
        } catch (Exception ignored) {
            return null;
        }
    }

    private Diseno buscarDiseno(String id) {
        return disenoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró el diseño solicitado."));
    }

    private void validarImagen(MultipartFile imagen) throws IOException {
        if (imagen == null || imagen.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una imagen no vacía.");
        }
        if (imagen.getSize() > MAX_IMAGE_SIZE_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La imagen supera el límite de 15 MB.");
        }

        String extension = obtenerExtensionPermitida(imagen.getOriginalFilename());
        byte[] contenido = imagen.getBytes();
        String mimeReal = detectarMimeReal(contenido);
        if (mimeReal == null || !CANONICAL_EXTENSION_BY_MIME.containsKey(mimeReal)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Solo se permiten imágenes JPEG, PNG o WEBP válidas.");
        }
        if (!MIME_BY_EXTENSION.get(extension).equals(mimeReal)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El contenido real de la imagen no coincide con su extensión.");
        }

        String mimeDeclarado = normalizarMime(imagen.getContentType());
        if (mimeDeclarado != null && (!CANONICAL_EXTENSION_BY_MIME.containsKey(mimeDeclarado)
                || !mimeDeclarado.equals(mimeReal))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El tipo MIME declarado no coincide con el contenido real de la imagen.");
        }

        if (!"image/webp".equals(mimeReal)) {
            validarImagenDecodificable(contenido);
        }
    }

    private String obtenerExtensionPermitida(String nombreOriginal) {
        if (nombreOriginal == null || nombreOriginal.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "El archivo debe tener una extensión de imagen permitida.");
        }
        String nombre = nombreOriginal.replace('\\', '/');
        nombre = nombre.substring(nombre.lastIndexOf('/') + 1);
        int punto = nombre.lastIndexOf('.');
        if (punto < 0 || punto == nombre.length() - 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "El archivo debe tener una extensión de imagen permitida.");
        }
        String extension = nombre.substring(punto + 1).toLowerCase(Locale.ROOT);
        if (!MIME_BY_EXTENSION.containsKey(extension)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Solo se permiten imágenes JPEG, PNG o WEBP.");
        }
        return extension;
    }

    private String normalizarMime(String mime) {
        if (mime == null || mime.isBlank()) {
            return null;
        }
        String normalizado = mime.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return "image/jpg".equals(normalizado) ? "image/jpeg" : normalizado;
    }

    private String detectarMimeReal(byte[] bytes) {
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
                && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A) {
            return "image/png";
        }
        if (bytes.length >= 20
                && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P'
                && (coincideChunk(bytes, "VP8 ")
                        || coincideChunk(bytes, "VP8L")
                        || coincideChunk(bytes, "VP8X"))) {
            long longitudRiff = (bytes[4] & 0xFFL)
                    | ((bytes[5] & 0xFFL) << 8)
                    | ((bytes[6] & 0xFFL) << 16)
                    | ((bytes[7] & 0xFFL) << 24);
            long longitudChunk = (bytes[16] & 0xFFL)
                    | ((bytes[17] & 0xFFL) << 8)
                    | ((bytes[18] & 0xFFL) << 16)
                    | ((bytes[19] & 0xFFL) << 24);
            long finChunk = 12 + longitudChunk;
            if (longitudChunk > 0
                    && longitudRiff >= finChunk
                    && longitudRiff + 8 <= bytes.length) {
                return "image/webp";
            }
        }
        return null;
    }

    private boolean coincideChunk(byte[] bytes, String chunk) {
        for (int index = 0; index < 4; index++) {
            if (bytes[12 + index] != (byte) chunk.charAt(index)) {
                return false;
            }
        }
        return true;
    }

    private void validarImagenDecodificable(byte[] contenido) {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(contenido))) {
            if (input == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El archivo no es una imagen válida.");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El archivo no es una imagen JPEG o PNG válida.");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                int ancho = reader.getWidth(0);
                int alto = reader.getHeight(0);
                if (ancho <= 0 || alto <= 0 || (long) ancho * alto > MAX_IMAGE_PIXELS) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Las dimensiones de la imagen no son válidas o son demasiado grandes.");
                }
            } finally {
                reader.dispose();
            }
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El archivo no es una imagen válida.", exception);
        }
    }
}
