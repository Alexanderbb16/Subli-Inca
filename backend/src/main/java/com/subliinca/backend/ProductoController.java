package com.subliinca.backend;

import com.subliinca.backend.service.CloudinaryService;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/productos")
public class ProductoController {

    private static final long MAX_IMAGE_SIZE_BYTES = 15L * 1024 * 1024;
    private static final long MAX_IMAGE_PIXELS = 40_000_000L;
    private static final Map<String, String> MIME_BY_EXTENSION = Map.of(
            "jpg", "image/jpeg",
            "jpeg", "image/jpeg",
            "png", "image/png",
            "webp", "image/webp");
    private static final Map<String, String> CANONICAL_EXTENSION_BY_MIME = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp");

    private final ProductoRepository productoRepository;
    private final CloudinaryService cloudinaryService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ProductoController(
            ProductoRepository productoRepository,
            CloudinaryService cloudinaryService) {
        this.productoRepository = productoRepository;
        this.cloudinaryService = cloudinaryService;
    }

    @GetMapping
    public List<Producto> obtenerProductos() {
        return productoRepository.findByActivoTrue();
    }

    @GetMapping("/{id}")
    public Producto obtenerProductoPorId(@PathVariable Long id) {
        return buscarProducto(id);
    }

    @GetMapping("/admin")
    public List<Producto> obtenerProductosParaAdministracion() {
        return productoRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> guardarProducto(@RequestBody Map<String, Object> payload) {
        try {
            Producto producto = new Producto();
            aplicarPayloadAProducto(producto, payload, true);
            Producto guardado = productoRepository.saveAndFlush(producto);
            return ResponseEntity.ok(guardado);
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", e.getClass().getSimpleName() + ": " + String.valueOf(e.getMessage())));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizarProducto(
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload) {
        try {
            Producto productoExistente = buscarProducto(id);
            aplicarPayloadAProducto(productoExistente, payload, false);
            Producto guardado = productoRepository.saveAndFlush(productoExistente);
            return ResponseEntity.ok(guardado);
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", e.getClass().getSimpleName() + ": " + String.valueOf(e.getMessage())));
        }
    }

    private void aplicarPayloadAProducto(Producto destino, Map<String, Object> payload, boolean esNuevo) throws IOException {
        if (payload == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El cuerpo del producto es obligatorio.");
        }
        String nombre = leerTexto(payload.get("nombre"));
        if (nombre == null || nombre.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del producto es obligatorio.");
        }
        String categoria = leerTexto(payload.get("categoria"));
        if (categoria == null || categoria.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La categoría del producto es obligatoria.");
        }
        if (categoria.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La categoría no puede superar los 60 caracteres.");
        }
        Double precio = leerNumero(payload.get("precio"));
        if (precio == null || precio < 0.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El precio debe ser mayor o igual a 0.");
        }

        destino.setNombre(nombre.trim());
        destino.setCategoria(categoria.trim());
        destino.setPrecio(precio);
        Object rawPrecioAnterior = payload.containsKey("precioAnterior")
                ? payload.get("precioAnterior")
                : payload.get("precioOriginal");
        Double precioAnterior = leerNumero(rawPrecioAnterior);
        if (precioAnterior != null && precioAnterior > precio) {
            destino.setPrecioAnterior(precioAnterior);
        } else {
            destino.setPrecioAnterior(null);
        }
        destino.setSubcategoria(leerTexto(payload.get("subcategoria")));
        destino.setDescripcion(leerTexto(payload.get("descripcion")));

        Object rawImagen = payload.containsKey("imagen") ? payload.get("imagen") : payload.get("imagenUrl");
        if (rawImagen != null || esNuevo) {
            destino.setImagen(procesarImagenParaAlmacenamiento(leerTexto(rawImagen)));
        }

        Object rawGaleria = payload.containsKey("imagenesAdicionales")
                ? payload.get("imagenesAdicionales")
                : payload.get("galeriaJson");
        String galeria = procesarGaleriaParaAlmacenamiento(rawGaleria);
        destino.setGaleriaJson(galeria);
        destino.setImagenesAdicionales(galeria);

        Object rawVariantes = payload.containsKey("variantesJson")
                ? payload.get("variantesJson")
                : payload.get("tallas");
        destino.setVariantesJson(serializarListaFlexible(rawVariantes));

        Object rawColores = payload.containsKey("coloresJson")
                ? payload.get("coloresJson")
                : payload.get("colores");
        destino.setColoresJson(serializarListaFlexible(rawColores));

        if (payload.containsKey("preciosTallasJson")) {
            destino.setPreciosTallasJson(serializarObjetoFlexible(payload.get("preciosTallasJson")));
        } else if (esNuevo) {
            destino.setPreciosTallasJson("{}");
        }

        Boolean personalizable = leerBooleano(payload.get("personalizable"), Boolean.TRUE);
        destino.setPersonalizable(personalizable);

        if (payload.containsKey("destacado")) {
            destino.setDestacado(leerBooleano(payload.get("destacado"), Boolean.FALSE));
        } else if (esNuevo) {
            destino.setDestacado(Boolean.FALSE);
        }

        if (esNuevo) {
            destino.setActivo(Boolean.TRUE);
        } else if (payload.containsKey("activo")) {
            destino.setActivo(leerBooleano(payload.get("activo"), Boolean.TRUE));
        }
    }

    private String leerTexto(Object valor) {
        if (valor == null) return null;
        return String.valueOf(valor);
    }

    private Double leerNumero(Object valor) {
        if (valor == null) return null;
        if (valor instanceof Number num) return num.doubleValue();
        try {
            return Double.parseDouble(String.valueOf(valor).trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Boolean leerBooleano(Object valor, Boolean predeterminado) {
        if (valor == null) return predeterminado;
        if (valor instanceof Boolean b) return b;
        String texto = String.valueOf(valor).trim().toLowerCase(Locale.ROOT);
        if ("true".equals(texto) || "1".equals(texto)) return Boolean.TRUE;
        if ("false".equals(texto) || "0".equals(texto)) return Boolean.FALSE;
        return predeterminado;
    }

    private String serializarListaFlexible(Object valor) {
        if (valor == null) return "[]";
        if (valor instanceof String texto) {
            String trimmed = texto.trim();
            return trimmed.isEmpty() ? "[]" : trimmed;
        }
        return objectMapper.writeValueAsString(valor);
    }

    private String serializarObjetoFlexible(Object valor) {
        if (valor == null) return "{}";
        if (valor instanceof String texto) {
            String trimmed = texto.trim();
            return trimmed.isEmpty() ? "{}" : trimmed;
        }
        return objectMapper.writeValueAsString(valor);
    }

    @PutMapping("/{id}/estado")
    public Producto cambiarEstadoProducto(
            @PathVariable Long id,
            @RequestBody Producto producto) {
        Producto productoExistente = buscarProducto(id);
        productoExistente.setActivo(producto.getActivo());
        return productoRepository.save(productoExistente);
    }

    @PostMapping("/imagen")
    public String guardarImagen(@RequestParam("imagen") MultipartFile imagen) throws IOException {
        validarImagen(imagen);
        return cloudinaryService.subirImagen(imagen);
    }

    @DeleteMapping("/{id}")
    public void eliminarProducto(@PathVariable Long id) {
        buscarProducto(id);
        productoRepository.deleteById(id);
    }

    private String procesarImagenParaAlmacenamiento(String valor) throws IOException {
        if (valor == null) {
            return null;
        }
        String trimmed = valor.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        if (trimmed.toLowerCase(Locale.ROOT).startsWith("data:image/")) {
            return cloudinaryService.subirImagenDataUrl(trimmed);
        }
        return trimmed;
    }

    private String procesarGaleriaParaAlmacenamiento(Object rawGaleria) throws IOException {
        if (rawGaleria == null) {
            return "[]";
        }
        List<String> entradas = new ArrayList<>();
        if (rawGaleria instanceof List<?> lista) {
            for (Object item : lista) {
                if (item != null) {
                    String texto = String.valueOf(item).trim();
                    if (!texto.isEmpty()) {
                        entradas.add(texto);
                    }
                }
            }
        } else if (rawGaleria instanceof String texto) {
            String trimmed = texto.trim();
            if (trimmed.isEmpty() || "[]".equals(trimmed)) {
                return "[]";
            }
            if (trimmed.startsWith("[")) {
                List<String> parsed = objectMapper.readValue(trimmed, new TypeReference<List<String>>() {});
                if (parsed != null) {
                    for (String item : parsed) {
                        if (item != null && !item.isBlank()) {
                            entradas.add(item.trim());
                        }
                    }
                }
            } else {
                entradas.add(trimmed);
            }
        } else {
            return serializarListaFlexible(rawGaleria);
        }

        List<String> procesadas = new ArrayList<>(entradas.size());
        for (String entrada : entradas) {
            String url = procesarImagenParaAlmacenamiento(entrada);
            if (url != null && !url.isBlank()) {
                procesadas.add(url);
            }
        }
        return objectMapper.writeValueAsString(procesadas);
    }

    private Producto buscarProducto(Long id) {
        return productoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No se encontró el producto solicitado."));
    }

    private record ValidatedImage(byte[] contenido, String mime, String extension) {
    }

    private ValidatedImage validarImagen(MultipartFile imagen) throws IOException {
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
        return new ValidatedImage(contenido, mimeReal, extension);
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
