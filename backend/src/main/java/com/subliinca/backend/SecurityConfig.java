package com.subliinca.backend;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.ServletContextInitializer;
import org.springframework.boot.web.server.Cookie;
import org.springframework.boot.web.server.servlet.CookieSameSiteSupplier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfig {

    private static final String DEFAULT_FRONTEND_ORIGINS =
            "http://localhost:5500,http://127.0.0.1:5500," +
            "http://localhost:5501,http://127.0.0.1:5501," +
            "http://localhost:3000,http://127.0.0.1:3000," +
            "http://192.168.100.28:5500";

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public LoginAttemptService loginAttemptService() {
        return new LoginAttemptService();
    }

    @Bean
    public AdminTokenService adminTokenService(
            @Value("${SUBLI_TOKEN_SECRET:}") String tokenSecret,
            @Value("${SUBLI_ADMIN_PASSWORD:}") String adminPassword) {
        String effectiveSecret = (tokenSecret != null && !tokenSecret.isBlank()) ? tokenSecret : adminPassword;
        return new AdminTokenService(effectiveSecret);
    }

    @Bean
    public ServletContextInitializer sessionCookieSettings(
            @Value("${server.servlet.session.cookie.secure:false}") boolean secureCookie) {
        return servletContext -> {
            servletContext.getSessionCookieConfig().setHttpOnly(true);
            servletContext.getSessionCookieConfig().setSecure(secureCookie);
        };
    }

    @Bean
    public CookieSameSiteSupplier sessionCookieSameSiteSupplier(Environment environment) {
        String sameSite = environment.getProperty("server.servlet.session.cookie.same-site", "lax");
        Cookie.SameSite sameSiteValue = Cookie.SameSite.valueOf(
                sameSite.trim().toUpperCase(Locale.ROOT));
        return CookieSameSiteSupplier.of(sameSiteValue).whenHasName("JSESSIONID");
    }

    @Bean
    public InMemoryUserDetailsManager userDetailsService(
            PasswordEncoder passwordEncoder,
            @Value("${SUBLI_ADMIN_USERNAME:}") String adminUsername,
            @Value("${SUBLI_ADMIN_PASSWORD:}") String adminPassword,
            @Value("${SUBLI_OWNER_VANESSA_USERNAME:vanessa}") String vanessaUsername,
            @Value("${SUBLI_OWNER_VANESSA_PASSWORD:}") String vanessaPassword,
            @Value("${SUBLI_OWNER_JOAQUIN_USERNAME:joaquin}") String joaquinUsername,
            @Value("${SUBLI_OWNER_JOAQUIN_PASSWORD:}") String joaquinPassword) {

        if (adminUsername.isBlank()) {
            throw new IllegalStateException("Falta configurar SUBLI_ADMIN_USERNAME");
        }
        if (adminPassword.length() < 16) {
            throw new IllegalStateException(
                    "SUBLI_ADMIN_PASSWORD debe tener al menos 16 caracteres");
        }

        Map<String, UserDetails> usersByKey = new LinkedHashMap<>();
        registerAdminAccount(usersByKey, passwordEncoder, adminUsername, adminPassword, adminPassword);
        registerAdminAccount(usersByKey, passwordEncoder, vanessaUsername, vanessaPassword, adminPassword);
        registerAdminAccount(usersByKey, passwordEncoder, joaquinUsername, joaquinPassword, adminPassword);

        return new InMemoryUserDetailsManager(new ArrayList<>(usersByKey.values())) {
            @Override
            public UserDetails loadUserByUsername(String username) {
                String normalized = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
                return super.loadUserByUsername(normalized);
            }
        };
    }

    private void registerAdminAccount(
            Map<String, UserDetails> usersByKey,
            PasswordEncoder passwordEncoder,
            String rawUsername,
            String rawPassword,
            String fallbackPassword) {
        String username = rawUsername == null ? "" : rawUsername.trim();
        if (username.isEmpty()) {
            return;
        }
        String key = username.toLowerCase(Locale.ROOT);
        if (usersByKey.containsKey(key)) {
            return;
        }
        String effectivePassword = (rawPassword == null || rawPassword.isBlank())
                ? fallbackPassword
                : rawPassword;
        if (effectivePassword.length() < 8) {
            throw new IllegalStateException(
                    "La contraseña de la cuenta administrativa '" + username + "' debe tener al menos 8 caracteres");
        }
        UserDetails user = User.builder()
                .username(username)
                .password(passwordEncoder.encode(effectivePassword))
                .roles("ADMIN")
                .build();
        usersByKey.put(key, user);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(Environment environment) {
        String configuredOrigins = environment.getProperty("SUBLI_CORS_ALLOWED_ORIGINS", "").trim();
        String allowedOrigins = configuredOrigins.isEmpty() ? DEFAULT_FRONTEND_ORIGINS : configuredOrigins;
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        if (origins.isEmpty() || origins.contains("*")) {
            throw new IllegalStateException(
                    "SUBLI_CORS_ALLOWED_ORIGINS debe contener orígenes explícitos; no se permite '*'");
        }

        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(
                "Authorization",
                "Content-Type",
                "X-CSRF-TOKEN",
                "X-XSRF-TOKEN",
                "X-Requested-With"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            LoginAttemptService loginAttemptService,
            AdminTokenService adminTokenService,
            UserDetailsService userDetailsService) throws Exception {
        OncePerRequestFilter bearerTokenAuthFilter = new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request,
                    HttpServletResponse response,
                    FilterChain filterChain) throws ServletException, IOException {
                if (SecurityContextHolder.getContext().getAuthentication() == null) {
                    String authHeader = request.getHeader("Authorization");
                    if (authHeader != null && authHeader.regionMatches(true, 0, "Bearer ", 0, 7)) {
                        String rawToken = authHeader.substring(7).trim();
                        adminTokenService.validateAndExtractUsername(rawToken).ifPresent(username -> {
                            try {
                                UserDetails userDetails = userDetailsService.loadUserByUsername(username);
                                UsernamePasswordAuthenticationToken authentication =
                                        new UsernamePasswordAuthenticationToken(
                                                userDetails,
                                                null,
                                                userDetails.getAuthorities());
                                SecurityContextHolder.getContext().setAuthentication(authentication);
                            } catch (UsernameNotFoundException ignored) {
                                // Token válido criptográficamente pero usuario ya no existe
                            }
                        });
                    }
                }
                filterChain.doFilter(request, response);
            }
        };

        OncePerRequestFilter loginRateLimitFilter = new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request,
                    HttpServletResponse response,
                    FilterChain filterChain) throws ServletException, IOException {
                if (HttpMethod.POST.matches(request.getMethod())
                        && "/api/auth/login".equals(request.getRequestURI())) {
                    String ip = extractClientIp(request);
                    String username = request.getParameter("username");
                    if (loginAttemptService.isBlocked(ip, username)) {
                        long remainingSeconds = Math.max(1, loginAttemptService.getRemainingLockSeconds(ip, username));
                        long remainingMinutes = Math.max(1, (long) Math.ceil(remainingSeconds / 60.0));
                        response.setStatus(429);
                        response.setHeader("Retry-After", String.valueOf(remainingSeconds));
                        response.setContentType("application/json;charset=UTF-8");
                        response.getWriter().write(
                                "{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Demasiados intentos fallidos. Por seguridad, espera "
                                        + remainingMinutes
                                        + (remainingMinutes == 1 ? " minuto" : " minutos")
                                        + " antes de volver a intentar.\"}");
                        return;
                    }
                }
                filterChain.doFilter(request, response);
            }
        };

        http
                .cors(Customizer.withDefaults())
                .headers(headers -> headers
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(frame -> frame.deny()))
                .csrf(csrf -> csrf.ignoringRequestMatchers(request -> {
                    String uri = request.getRequestURI();
                    if (HttpMethod.POST.matches(request.getMethod())
                            && ("/api/pedidos".equals(uri)
                                    || "/api/reclamaciones".equals(uri)
                                    || "/api/auth/token-login".equals(uri))) {
                        return true;
                    }
                    String authHeader = request.getHeader("Authorization");
                    boolean hasBearer = authHeader != null && authHeader.regionMatches(true, 0, "Bearer ", 0, 7);
                    return hasBearer && (uri.startsWith("/api/") || "/logout".equals(uri));
                }))
                .addFilterBefore(bearerTokenAuthFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(loginRateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/",
                                "/index.html",
                                "/login.html",
                                "/admin.html",
                                "/css/**",
                                "/js/**",
                                "/assets/**")
                        .permitAll()
                        .requestMatchers("/api/auth/csrf", "/api/auth/login", "/api/auth/token-login")
                        .permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/productos", "/api/productos/*", "/api/configuracion")
                        .permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/pedidos", "/api/reclamaciones")
                        .permitAll()
                        .requestMatchers("/api/**")
                        .hasRole("ADMIN")
                        .anyRequest()
                        .permitAll())
                .httpBasic(basic -> basic
                        .authenticationEntryPoint((request, response, exception) ->
                                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED)))
                .formLogin(form -> form
                        .loginProcessingUrl("/api/auth/login")
                        .usernameParameter("username")
                        .passwordParameter("password")
                        .successHandler((request, response, authentication) -> {
                            loginAttemptService.recordSuccess(
                                    extractClientIp(request),
                                    request.getParameter("username"));
                            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
                        })
                        .failureHandler((request, response, exception) -> {
                            loginAttemptService.recordFailure(
                                    extractClientIp(request),
                                    request.getParameter("username"));
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                        }))
                .logout(logout -> logout
                        .logoutUrl("/logout")
                        .invalidateHttpSession(true)
                        .clearAuthentication(true)
                        .deleteCookies("JSESSIONID")
                        .logoutSuccessHandler((request, response, authentication) ->
                                response.setStatus(HttpServletResponse.SC_NO_CONTENT)))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) ->
                                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED)));

        return http.build();
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            String firstIp = forwardedFor.split(",")[0].trim();
            if (!firstIp.isEmpty()) {
                return firstIp;
            }
        }
        return request.getRemoteAddr();
    }
}
