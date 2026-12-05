package com.subliinca.backend;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserDetailsService userDetailsService;
    private final PasswordEncoder passwordEncoder;
    private final AdminTokenService adminTokenService;
    private final LoginAttemptService loginAttemptService;

    public AuthController(
            UserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder,
            AdminTokenService adminTokenService,
            LoginAttemptService loginAttemptService) {
        this.userDetailsService = userDetailsService;
        this.passwordEncoder = passwordEncoder;
        this.adminTokenService = adminTokenService;
        this.loginAttemptService = loginAttemptService;
    }

    @GetMapping("/csrf")
    public CsrfToken csrfToken(CsrfToken csrfToken) {
        return csrfToken;
    }

    @GetMapping("/session")
    public Map<String, Object> session(Authentication authentication) {
        return Map.of(
                "authenticated", true,
                "username", authentication.getName());
    }

    @PostMapping("/token-login")
    public ResponseEntity<Map<String, Object>> tokenLogin(
            @RequestBody(required = false) Map<String, String> credentials,
            HttpServletRequest request) {
        String rawUsername = credentials == null ? "" : String.valueOf(credentials.getOrDefault("username", ""));
        String rawPassword = credentials == null ? "" : String.valueOf(credentials.getOrDefault("password", ""));
        String username = rawUsername.trim().toLowerCase(Locale.ROOT);
        String clientIp = extractClientIp(request);

        if (loginAttemptService.isBlocked(clientIp, username)) {
            long remainingSeconds = Math.max(1, loginAttemptService.getRemainingLockSeconds(clientIp, username));
            long remainingMinutes = Math.max(1, (long) Math.ceil(remainingSeconds / 60.0));
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("status", 429);
            body.put("error", "Too Many Requests");
            body.put("message", "Demasiados intentos fallidos. Por seguridad, espera "
                    + remainingMinutes
                    + (remainingMinutes == 1 ? " minuto" : " minutos")
                    + " antes de volver a intentar.");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", String.valueOf(remainingSeconds))
                    .body(body);
        }

        if (username.isEmpty() || rawPassword.isEmpty()) {
            loginAttemptService.recordFailure(clientIp, username);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Usuario o contraseña incorrectos."));
        }

        UserDetails userDetails;
        try {
            userDetails = userDetailsService.loadUserByUsername(username);
        } catch (UsernameNotFoundException notFound) {
            loginAttemptService.recordFailure(clientIp, username);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Usuario o contraseña incorrectos."));
        }

        if (!passwordEncoder.matches(rawPassword, userDetails.getPassword())) {
            loginAttemptService.recordFailure(clientIp, username);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Usuario o contraseña incorrectos."));
        }

        loginAttemptService.recordSuccess(clientIp, username);

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                userDetails,
                null,
                userDetails.getAuthorities());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        HttpSession session = request.getSession(true);
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);

        String token = adminTokenService.createToken(userDetails.getUsername());
        Map<String, Object> userMap = new LinkedHashMap<>();
        userMap.put("username", userDetails.getUsername());
        userMap.put("role", "ADMIN");

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("token", token);
        response.put("user", userMap);
        return ResponseEntity.ok(response);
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
