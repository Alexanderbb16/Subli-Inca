package com.subliinca.backend;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(
        controllers = { AuthController.class, ConfiguracionTallerController.class },
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://localhost:5500"
        })
@Import(SecurityConfig.class)
class TokenAuthTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductoRepository productoRepository;

    @MockitoBean
    private ConfiguracionTallerRepository configuracionTallerRepository;

    @Test
    void tokenLoginAndBearerAccessWorkWithoutCookiesOrCsrf() throws Exception {
        ConfiguracionTaller existing = ConfiguracionTaller.porDefecto();
        when(configuracionTallerRepository.findById(ConfiguracionTaller.SINGLETON_ID))
                .thenReturn(Optional.of(existing));
        when(configuracionTallerRepository.save(any(ConfiguracionTaller.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MvcResult loginResult = mockMvc.perform(post("/api/auth/token-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"  TEST-ADMIN  \",\"password\":\"test-only-password-12345\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value("test-admin"))
                .andReturn();

        String body = loginResult.getResponse().getContentAsString();
        Matcher matcher = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]+)\"").matcher(body);
        if (!matcher.find()) {
            throw new AssertionError("No se encontró token en la respuesta: " + body);
        }
        String token = matcher.group(1);

        mockMvc.perform(get("/api/auth/session")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("test-admin"));

        mockMvc.perform(put("/api/configuracion")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessName\":\"SUBLI-INCA Mobile\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("SUBLI-INCA Mobile"));
    }

    @Test
    void invalidBearerTokenIsRejectedWith401() throws Exception {
        mockMvc.perform(get("/api/auth/session")
                        .header("Authorization", "Bearer invalid.token"))
                .andExpect(status().isUnauthorized());
    }
}
