package com.subliinca.backend.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import java.io.IOException;
import java.util.Base64;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class CloudinaryService {

    private static final String PRODUCTOS_FOLDER = "subli-inca/productos";

    private final Cloudinary cloudinary;

    public CloudinaryService(Cloudinary cloudinary) {
        this.cloudinary = cloudinary;
    }

    public String subirImagen(MultipartFile archivo) throws IOException {
        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("El archivo de imagen está vacío.");
        }
        return subirImagenBytes(archivo.getBytes());
    }

    public String subirImagenDataUrl(String dataUrl) throws IOException {
        if (dataUrl == null || dataUrl.isBlank()) {
            throw new IllegalArgumentException("La imagen en Base64 está vacía.");
        }
        String trimmed = dataUrl.trim();
        int commaIndex = trimmed.indexOf(',');
        if (!trimmed.startsWith("data:image/") || commaIndex < 0) {
            throw new IllegalArgumentException("Formato de imagen Data URL no válido.");
        }
        String base64Payload = trimmed.substring(commaIndex + 1).replaceAll("\\s+", "");
        byte[] bytes = Base64.getDecoder().decode(base64Payload);
        if (bytes.length == 0) {
            throw new IllegalArgumentException("La imagen en Base64 no contiene datos.");
        }
        return subirImagenBytes(bytes);
    }

    private String subirImagenBytes(byte[] contenido) throws IOException {
        Map<?, ?> resultado = cloudinary.uploader().upload(
                contenido,
                ObjectUtils.asMap(
                        "folder", PRODUCTOS_FOLDER,
                        "resource_type", "image"
                )
        );
        Object secureUrl = resultado != null ? resultado.get("secure_url") : null;
        if (secureUrl == null || secureUrl.toString().isBlank()) {
            throw new IOException("Cloudinary no devolvió una URL segura (secure_url) para la imagen.");
        }
        return secureUrl.toString();
    }
}
