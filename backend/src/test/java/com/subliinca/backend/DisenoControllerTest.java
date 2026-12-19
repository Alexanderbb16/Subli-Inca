package com.subliinca.backend;

import com.subliinca.backend.service.CloudinaryService;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = DisenoController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class DisenoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DisenoRepository disenoRepository;

    @MockitoBean
    private ProductoRepository productoRepository;

    @MockitoBean
    private CloudinaryService cloudinaryService;

    @Test
    void disenosRoutesRequireAdminAuthentication() throws Exception {
        mockMvc.perform(get("/api/disenos")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/disenos").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Arte 1\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void disenosCrudWorksAndStripsBlobUrls() throws Exception {
        Diseno existing = new Diseno();
        existing.setId("dis-1");
        existing.setNombre("Taza Mamá");
        existing.setCategoria("Taza");
        existing.setEstado("En revisión");
        existing.setImagenUrl("https://res.cloudinary.com/demo/image/upload/v1/subli-inca/disenos/taza.webp");
        existing.setFechaCreacion(Instant.parse("2026-12-18T15:00:00Z"));
        existing.setFechaActualizacion(Instant.parse("2026-12-18T15:00:00Z"));

        when(disenoRepository.saveAndFlush(any(Diseno.class))).thenAnswer(inv -> inv.getArgument(0));
        when(disenoRepository.findAllByOrderByFechaCreacionDesc()).thenReturn(List.of(existing));
        when(disenoRepository.findById("dis-1")).thenReturn(Optional.of(existing));
        when(disenoRepository.existsById("dis-1")).thenReturn(true);

        mockMvc.perform(post("/api/disenos")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Polo Cusco",
                                  "categoria": "Polo",
                                  "estado": "Aprobado",
                                  "imagenUrl": "blob:https://example.com/12345"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nombre").value("Polo Cusco"))
                .andExpect(jsonPath("$.categoria").value("Polo"))
                .andExpect(jsonPath("$.estado").value("Aprobado"))
                .andExpect(jsonPath("$.imagenUrl").value(""));

        mockMvc.perform(get("/api/disenos").with(user("test-admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("dis-1"))
                .andExpect(jsonPath("$[0].imagenUrl").value("https://res.cloudinary.com/demo/image/upload/v1/subli-inca/disenos/taza.webp"));

        mockMvc.perform(put("/api/disenos/dis-1")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Taza Mamá Editada",
                                  "categoria": "Taza",
                                  "estado": "Listo para taller",
                                  "imagenUrl": "https://res.cloudinary.com/demo/image/upload/v2/subli-inca/disenos/taza-v2.webp"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nombre").value("Taza Mamá Editada"))
                .andExpect(jsonPath("$.estado").value("Listo para taller"))
                .andExpect(jsonPath("$.imagenUrl").value("https://res.cloudinary.com/demo/image/upload/v2/subli-inca/disenos/taza-v2.webp"));

        mockMvc.perform(delete("/api/disenos/dis-1")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isNoContent());
        verify(disenoRepository).deleteById("dis-1");
    }

    @Test
    void dataUrlInDisenoPayloadIsUploadedToCloudinary() throws Exception {
        String expectedUrl = "https://res.cloudinary.com/demo/image/upload/v1/subli-inca/disenos/migrated.png";
        when(cloudinaryService.subirImagenDataUrl(any(), eq(CloudinaryService.DISENOS_FOLDER)))
                .thenReturn(expectedUrl);
        when(disenoRepository.saveAndFlush(any(Diseno.class))).thenAnswer(inv -> inv.getArgument(0));

        mockMvc.perform(post("/api/disenos")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Cojín Aniversario",
                                  "categoria": "Cojín",
                                  "imagenUrl": "data:image/png;base64,iVBORw0KGgo="
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.imagenUrl").value(expectedUrl));

        verify(cloudinaryService).subirImagenDataUrl(any(), eq(CloudinaryService.DISENOS_FOLDER));
    }

    @Test
    void uploadsValidWebpImageToCloudinaryDisenosFolder() throws Exception {
        byte[] minimalWebp = createMinimalWebpBytes();
        String expectedUrl = "https://res.cloudinary.com/demo/image/upload/v1/subli-inca/disenos/arte.webp";
        when(cloudinaryService.subirImagen(any(), eq(CloudinaryService.DISENOS_FOLDER)))
                .thenReturn(expectedUrl);

        MockMultipartFile file = new MockMultipartFile(
                "imagen",
                "arte.webp",
                "image/webp",
                minimalWebp);

        mockMvc.perform(multipart("/api/disenos/imagen")
                        .file(file)
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(expectedUrl));

        verify(cloudinaryService).subirImagen(any(), eq(CloudinaryService.DISENOS_FOLDER));
    }

    @Test
    void rejectsSpoofedImageOnDisenoUpload() throws Exception {
        MockMultipartFile fakeWebp = new MockMultipartFile(
                "imagen",
                "malicioso.webp",
                "image/webp",
                "not-a-real-webp".getBytes());

        mockMvc.perform(multipart("/api/disenos/imagen")
                        .file(fakeWebp)
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf()))
                .andExpect(status().isBadRequest());

        verify(cloudinaryService, never()).subirImagen(any(), any());
    }

    private byte[] createMinimalWebpBytes() {
        byte[] bytes = new byte[24];
        bytes[0] = 'R';
        bytes[1] = 'I';
        bytes[2] = 'F';
        bytes[3] = 'F';
        bytes[4] = 16;
        bytes[8] = 'W';
        bytes[9] = 'E';
        bytes[10] = 'B';
        bytes[11] = 'P';
        bytes[12] = 'V';
        bytes[13] = 'P';
        bytes[14] = '8';
        bytes[15] = 'L';
        bytes[16] = 4;
        bytes[20] = 0x2F;
        return bytes;
    }
}
