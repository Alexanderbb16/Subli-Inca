package com.subliinca.backend;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpSession;
import java.util.List;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(
        controllers = AuthController.class,
        properties = {
                "SUBLI_ADMIN_USERNAME=test-admin",
                "SUBLI_ADMIN_PASSWORD=test-only-password-12345",
                "SUBLI_CORS_ALLOWED_ORIGINS=http://127.0.0.1:5500,http://localhost:5500"
        })
@Import(SecurityConfig.class)
class SecurityConfigTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductoRepository productoRepository;

    @Test
    void publicCatalogueDoesNotRequireAnAdminSession() throws Exception {
        mockMvc.perform(get("/api/productos"))
                .andExpect(status().isNotFound());
    }

    @Test
    void csrfEndpointProvidesTheTokenNeededByTheJavaScriptClient() throws Exception {
        mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.headerName").value("X-CSRF-TOKEN"));
    }

    @Test
    void csrfTokenFromEndpointCanBeSubmittedToLogin() throws Exception {
        MvcResult tokenResult = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        String responseBody = tokenResult.getResponse().getContentAsString();
        Matcher tokenMatcher = Pattern.compile("\"token\":\"([^\"]+)\"")
                .matcher(responseBody);
        org.junit.jupiter.api.Assertions.assertTrue(tokenMatcher.find());
        String token = tokenMatcher.group(1);
        MockHttpSession session = (MockHttpSession) tokenResult.getRequest().getSession(false);

        mockMvc.perform(post("/api/auth/login")
                        .session(session)
                        .header("X-CSRF-TOKEN", token)
                        .param("username", "test-admin")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().doesNotExist("Location"));
    }

    @Test
    void administrativeReadRequiresAnAdminSession() throws Exception {
        mockMvc.perform(get("/api/productos/admin"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void publicOrderCreationDoesNotRequireCsrfOrAnAdminSession() throws Exception {
        mockMvc.perform(post("/api/pedidos"))
                .andExpect(status().isNotFound());
    }

    @Test
    void orderManagementRoutesRequireAnAdminSession() throws Exception {
        mockMvc.perform(get("/api/pedidos"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/pedidos/1").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/pedidos/1").with(csrf()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void protectedSessionEndpointAcceptsBasicAuthenticationWithoutAChallenge() throws Exception {
        mockMvc.perform(get("/api/auth/session")
                        .header("Authorization", basicAuthorization("test-admin", "test-only-password-12345")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("test-admin"));
    }

    @Test
    void invalidBasicCredentialsReturnUnauthorizedWithoutBrowserChallenge() throws Exception {
        mockMvc.perform(get("/api/auth/session")
                        .header("Authorization", basicAuthorization("test-admin", "wrong-password")))
                .andExpect(status().isUnauthorized())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().doesNotExist("WWW-Authenticate"));
    }

    @Test
    void allAdministrativeMutationRoutesRequireAnAdminSession() throws Exception {
        mockMvc.perform(post("/api/productos").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/productos/1").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/productos/1/estado").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/productos/1").with(csrf()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/productos/imagen").with(csrf()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void csrfIsRequiredForAdministrativeMutationRoutes() throws Exception {
        mockMvc.perform(post("/api/productos"))
                .andExpect(status().isForbidden());
    }

    @Test
    void invalidCredentialsAreRejected() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "test-admin")
                        .param("password", "wrong-password"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void successfulLoginCreatesAnAuthenticatedSession() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "test-admin")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);

        mockMvc.perform(get("/api/auth/session").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("test-admin"));
    }

    @Test
    void authenticatedAdminCanReachProtectedProductRoutes() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "test-admin")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andReturn();
        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);

        mockMvc.perform(get("/api/productos/admin").session(session))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/productos").session(session).with(csrf()))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/api/productos/1").session(session).with(csrf()))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/api/productos/1/estado").session(session).with(csrf()))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/productos/1").session(session).with(csrf()))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/productos/imagen").session(session).with(csrf()))
                .andExpect(status().isNotFound());
    }

    @Test
    void logoutInvalidatesTheAuthenticatedSession() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "test-admin")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);

        mockMvc.perform(post("/logout").session(session).with(csrf()))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/auth/session").session(session))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void corsAllowsConfiguredFrontendWithCredentials() throws Exception {
        for (String origin : List.of("http://localhost:5500", "http://127.0.0.1:5500")) {
            mockMvc.perform(options("/api/auth/login")
                            .header("Origin", origin)
                            .header("Access-Control-Request-Method", "POST")
                            .header("Access-Control-Request-Headers",
                                    "authorization,content-type,x-csrf-token,x-xsrf-token,x-requested-with"))
                    .andExpect(status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                            .header().string("Access-Control-Allow-Origin", origin))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                            .header().string("Access-Control-Allow-Credentials", "true"));
        }
    }

    @Test
    void ownerAccountsCanMaintainSimultaneousActiveSessionsAcrossDevices() throws Exception {
        MvcResult vanessaLogin = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "vanessa")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andReturn();
        MockHttpSession vanessaSession = (MockHttpSession) vanessaLogin.getRequest().getSession(false);

        MvcResult joaquinLogin = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .param("username", "joaquin")
                        .param("password", "test-only-password-12345"))
                .andExpect(status().isNoContent())
                .andReturn();
        MockHttpSession joaquinSession = (MockHttpSession) joaquinLogin.getRequest().getSession(false);

        mockMvc.perform(get("/api/auth/session").session(vanessaSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("vanessa"));

        mockMvc.perform(get("/api/auth/session").session(joaquinSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("joaquin"));
    }

    @Test
    void bruteForceLoginAttemptsAreTemporarilyBlockedWithTooManyRequests() throws Exception {
        String targetUser = "brute-force-target";
        for (int attempt = 1; attempt <= 5; attempt++) {
            mockMvc.perform(post("/api/auth/login")
                            .with(csrf())
                            .header("X-Forwarded-For", "203.0.113.55")
                            .param("username", targetUser)
                            .param("password", "wrong-password"))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .header("X-Forwarded-For", "203.0.113.55")
                        .param("username", targetUser)
                        .param("password", "wrong-password"))
                .andExpect(status().isTooManyRequests())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().exists("Retry-After"))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Demasiados intentos fallidos")));
    }

    @Test
    void securityHeadersIncludeNoSniffAndFrameDeny() throws Exception {
        mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().string("X-Frame-Options", "DENY"));
    }

    @Test
    void corsRejectsUnlistedFrontendOrigins() throws Exception {
        mockMvc.perform(options("/api/auth/login")
                        .header("Origin", "https://unlisted.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
    }

    private String basicAuthorization(String username, String password) {
        String credentials = username + ":" + password;
        return "Basic " + Base64.getEncoder().encodeToString(
                credentials.getBytes(StandardCharsets.UTF_8));
    }
}
