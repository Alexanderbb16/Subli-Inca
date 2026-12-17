package com.subliinca.backend;

import com.subliinca.backend.service.CloudinaryService;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = ProductoController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class ProductoImageUploadTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductoRepository productoRepository;

    @MockitoBean
    private CloudinaryService cloudinaryService;

    @Test
    void acceptsValidWebpImageAndReturnsCloudinarySecureUrl() throws Exception {
        byte[] minimalWebp = createMinimalWebpBytes();
        String expectedUrl = "https://res.cloudinary.com/demo/image/upload/v1/subli-inca/productos/polo.webp";
        when(cloudinaryService.subirImagen(any())).thenReturn(expectedUrl);

        MockMultipartFile file = new MockMultipartFile(
                "imagen",
                "polo-personalizado.webp",
                "image/webp",
                minimalWebp);

        mockMvc.perform(multipart("/api/productos/imagen")
                        .file(file)
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(expectedUrl));

        verify(cloudinaryService).subirImagen(any());
    }

    @Test
    void rejectsDisallowedMimeTypeOrSpoofedWebpContent() throws Exception {
        MockMultipartFile fakeWebp = new MockMultipartFile(
                "imagen",
                "malicioso.webp",
                "image/webp",
                "not-a-real-webp".getBytes());

        mockMvc.perform(multipart("/api/productos/imagen")
                        .file(fakeWebp)
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isBadRequest());

        verify(cloudinaryService, never()).subirImagen(any());
    }

    private byte[] createMinimalWebpBytes() {
        // Minimal valid RIFF + WEBP + VP8L container (12-byte header + 8-byte VP8L chunk header + 4-byte payload)
        byte[] bytes = new byte[24];
        bytes[0] = 'R';
        bytes[1] = 'I';
        bytes[2] = 'F';
        bytes[3] = 'F';
        // RIFF payload length = 24 - 8 = 16
        bytes[4] = 16;
        bytes[8] = 'W';
        bytes[9] = 'E';
        bytes[10] = 'B';
        bytes[11] = 'P';
        bytes[12] = 'V';
        bytes[13] = 'P';
        bytes[14] = '8';
        bytes[15] = 'L';
        // Chunk length = 4
        bytes[16] = 4;
        // Dummy VP8L payload bytes
        bytes[20] = 0x2F;
        bytes[21] = 0x00;
        bytes[22] = 0x00;
        bytes[23] = 0x00;
        return bytes;
    }
}
