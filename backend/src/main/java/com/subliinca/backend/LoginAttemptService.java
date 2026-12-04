package com.subliinca.backend;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

public class LoginAttemptService {

    static final int MAX_ATTEMPTS = 5;
    static final Duration WINDOW = Duration.ofMinutes(10);
    static final Duration LOCK_DURATION = Duration.ofMinutes(10);

    private final ConcurrentHashMap<String, AttemptState> attempts = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptService() {
        this(Clock.systemUTC());
    }

    LoginAttemptService(Clock clock) {
        this.clock = clock;
    }

    public boolean isBlocked(String ip, String username) {
        String key = buildKey(ip, username);
        AttemptState state = attempts.get(key);
        if (state == null) {
            return false;
        }
        Instant now = clock.instant();
        if (state.lockedUntil != null && now.isBefore(state.lockedUntil)) {
            return true;
        }
        if (state.lockedUntil != null && !now.isBefore(state.lockedUntil)) {
            attempts.remove(key, state);
        }
        return false;
    }

    public long getRemainingLockSeconds(String ip, String username) {
        AttemptState state = attempts.get(buildKey(ip, username));
        if (state == null || state.lockedUntil == null) {
            return 0;
        }
        long remaining = Duration.between(clock.instant(), state.lockedUntil).getSeconds();
        return Math.max(0, remaining);
    }

    public void recordFailure(String ip, String username) {
        String key = buildKey(ip, username);
        Instant now = clock.instant();
        attempts.compute(key, (k, existing) -> {
            if (existing == null || now.isAfter(existing.firstFailureAt.plus(WINDOW))) {
                return new AttemptState(1, now, null);
            }
            if (existing.lockedUntil != null && now.isBefore(existing.lockedUntil)) {
                return existing;
            }
            int nextCount = existing.failures + 1;
            Instant lockedUntil = nextCount >= MAX_ATTEMPTS ? now.plus(LOCK_DURATION) : null;
            return new AttemptState(nextCount, existing.firstFailureAt, lockedUntil);
        });
    }

    public void recordSuccess(String ip, String username) {
        attempts.remove(buildKey(ip, username));
    }

    private String buildKey(String ip, String username) {
        String safeIp = ip == null ? "unknown" : ip.trim();
        String safeUser = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        return safeIp + "|" + safeUser;
    }

    private record AttemptState(int failures, Instant firstFailureAt, Instant lockedUntil) {
    }
}
