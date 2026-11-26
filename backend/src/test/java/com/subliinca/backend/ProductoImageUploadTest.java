package com.subliinca.backend;

import static org.hamcrest.Matchers.matchesPattern;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(
        controllers = ProductoController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class ProductoImageUploadTest {

    @TempDir
    static Path tempImageDir;

    @DynamicPropertySource
    static void registerImageDirectory(DynamicPropertyRegistry registry) {
        registry.add("subli.product-image-dir", () -> tempImageDir.toAbsolutePath().toString());
    }

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductoRepository productoRepository;

    @Test
    void acceptsValidWebpImageAndSavesCleanWebpFilename() throws Exception {
        byte[] minimalWebp = createMinimalWebpBytes();
        MockMultipartFile file = new MockMultipartFile(
                "imagen",
                "polo-personalizado.webp",
                "image/webp",
                minimalWebp);

        MvcResult result = mockMvc.perform(multipart("/api/productos/imagen")
                        .file(file)
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(matchesPattern("^[0-9a-f\\-]+\\.webp$")))
                .andReturn();

        String savedName = result.getResponse().getContentAsString();
        assertTrue(Files.exists(tempImageDir.resolve(savedName)));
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
