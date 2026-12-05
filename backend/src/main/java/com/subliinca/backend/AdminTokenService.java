package com.subliinca.backend;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class AdminTokenService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final long TOKEN_TTL_SECONDS = 60L * 60L * 24L * 7L; // 7 días

    private final byte[] secretKeyBytes;

    public AdminTokenService(String secretMaterial) {
        if (secretMaterial == null || secretMaterial.isBlank()) {
            throw new IllegalStateException("Falta material secreto para firmar tokens administrativos.");
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            this.secretKeyBytes = digest.digest(
                    ("subli-inca-admin-token-v1:" + secretMaterial).getBytes(StandardCharsets.UTF_8));
        } catch (Exception exception) {
            throw new IllegalStateException("No se pudo inicializar AdminTokenService.", exception);
        }
    }

    public String createToken(String username) {
        String cleanUser = username == null ? "" : username.trim();
        long expiresAt = Instant.now().getEpochSecond() + TOKEN_TTL_SECONDS;
        String payload = cleanUser + "|" + expiresAt;
        String encodedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String signature = sign(encodedPayload);
        return encodedPayload + "." + signature;
    }

    public Optional<String> validateAndExtractUsername(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        String[] parts = token.trim().split("\\.");
        if (parts.length != 2) {
            return Optional.empty();
        }
        String encodedPayload = parts[0];
        String providedSignature = parts[1];
        String expectedSignature = sign(encodedPayload);

        if (!MessageDigest.isEqual(
                expectedSignature.getBytes(StandardCharsets.UTF_8),
                providedSignature.getBytes(StandardCharsets.UTF_8))) {
            return Optional.empty();
        }

        try {
            String decoded = new String(
                    Base64.getUrlDecoder().decode(encodedPayload),
                    StandardCharsets.UTF_8);
            int sep = decoded.lastIndexOf('|');
            if (sep <= 0 || sep >= decoded.length() - 1) {
                return Optional.empty();
            }
            String username = decoded.substring(0, sep).trim();
            long expiresAt = Long.parseLong(decoded.substring(sep + 1));
            if (username.isEmpty() || Instant.now().getEpochSecond() > expiresAt) {
                return Optional.empty();
            }
            return Optional.of(username);
        } catch (Exception exception) {
            return Optional.empty();
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secretKeyBytes, HMAC_ALGORITHM));
            byte[] rawHmac = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(rawHmac);
        } catch (Exception exception) {
            throw new IllegalStateException("No se pudo firmar el token administrativo.", exception);
        }
    }
}
