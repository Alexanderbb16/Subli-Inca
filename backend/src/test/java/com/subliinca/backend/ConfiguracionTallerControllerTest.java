package com.subliinca.backend;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = ConfiguracionTallerController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class ConfiguracionTallerControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ConfiguracionTallerRepository repository;

    @MockitoBean
    private ProductoRepository productoRepository;

    @Test
    void publicGetInitializesDefaultAdvisorsWhenEmpty() throws Exception {
        when(repository.findById(ConfiguracionTaller.SINGLETON_ID)).thenReturn(Optional.empty());
        when(repository.save(any(ConfiguracionTaller.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(get("/api/configuracion"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("SUBLI-INCA"))
                .andExpect(jsonPath("$.whatsappAdvisors[0].number").value("51912689377"))
                .andExpect(jsonPath("$.whatsappAdvisors[0].activo").value(true))
                .andExpect(jsonPath("$.whatsappAdvisors[1].number").value("51978323792"))
                .andExpect(jsonPath("$.whatsappAdvisors[1].activo").value(true));
    }

    @Test
    void putRequiresAdminSession() throws Exception {
        mockMvc.perform(put("/api/configuracion")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessName\":\"SUBLI-INCA\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminCanUpdateWorkshopSettingsAndAdvisors() throws Exception {
        ConfiguracionTaller existing = ConfiguracionTaller.porDefecto();
        when(repository.findById(ConfiguracionTaller.SINGLETON_ID)).thenReturn(Optional.of(existing));
        when(repository.save(any(ConfiguracionTaller.class))).thenAnswer(invocation -> invocation.getArgument(0));

        String payload = """
                {
                  "businessName": "SUBLI-INCA Cusco",
                  "receiptMessage": "Gracias por tu compra.",
                  "whatsappAdvisors": [
                    { "id": "advisor1", "name": "Vanessa", "number": "912689377", "activo": true },
                    { "id": "advisor2", "name": "Joaquín", "number": "51999888777", "activo": false }
                  ]
                }
                """;

        mockMvc.perform(put("/api/configuracion")
                        .with(user("test-admin").roles("ADMIN"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("SUBLI-INCA Cusco"))
                .andExpect(jsonPath("$.receiptMessage").value("Gracias por tu compra."))
                .andExpect(jsonPath("$.whatsappAdvisors[0].number").value("51912689377"))
                .andExpect(jsonPath("$.whatsappAdvisors[0].activo").value(true))
                .andExpect(jsonPath("$.whatsappAdvisors[1].number").value("51999888777"))
                .andExpect(jsonPath("$.whatsappAdvisors[1].activo").value(false));
    }
}
