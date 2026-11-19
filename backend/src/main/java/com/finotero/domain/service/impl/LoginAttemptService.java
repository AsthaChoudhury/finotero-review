package com.finotero.domain.service.impl;

import com.finotero.domain.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.LockedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class LoginAttemptService {

    static final int MAX_FAILURES = 5;
    static final Duration LOCK_FOR = Duration.ofMinutes(15);
    static final Duration TRUST_FOR = Duration.ofDays(30);
    static final int MAX_TRACKED = 10_000;

    private final UserRepository userRepository;
    private final Clock clock;
    private final int maxFailuresPerIp;

    private final Map<String, Window> failuresByIp = new ConcurrentHashMap<>();
    private final Map<String, Window> failuresByUnknownEmail = new ConcurrentHashMap<>();
    private final Map<String, Window> signedInFrom = new ConcurrentHashMap<>();

    private record Window(int count, Instant endsAt) {
    }

    public LoginAttemptService(UserRepository userRepository, Clock clock,
            @Value("${app.security.login-max-failures-per-ip:20}") int maxFailuresPerIp) {
        this.userRepository = userRepository;
        this.clock = clock;
        this.maxFailuresPerIp = maxFailuresPerIp;
    }

    @Transactional(readOnly = true)
    public void checkNotLocked(String email, String ip) {
        Instant now = clock.instant();
        Window ipWindow = live(failuresByIp, ip, now);
        if (ipWindow != null && ipWindow.count() >= maxFailuresPerIp
                && live(signedInFrom, pair(email, ip), now) == null) {
            throw new LockedException("Too many wrong passwords from this network. Try again in "
                    + minutes(now, ipWindow.endsAt()) + ".");
        }
        var user = userRepository.findByEmail(email);
        if (user.isPresent()) {
            OffsetDateTime at = OffsetDateTime.now(clock);
            if (user.get().isLocked(at)) {
                throw locked(Duration.between(at, user.get().getLockedUntil()));
            }
            return;
        }
        Window emailWindow = live(failuresByUnknownEmail, normalize(email), now);
        if (emailWindow != null && emailWindow.count() >= MAX_FAILURES) {
            throw locked(Duration.between(now, emailWindow.endsAt()));
        }
    }

    @Transactional
    public void recordFailure(String email, String ip) {
        Instant now = clock.instant();
        bump(failuresByIp, ip, now);
        int updated = userRepository.recordFailedLogin(email, MAX_FAILURES, OffsetDateTime.now(clock).plus(LOCK_FOR));
        if (updated == 0) {
            bump(failuresByUnknownEmail, normalize(email), now);
        }
    }

    public void recordSuccess(String email, String ip) {
        Instant now = clock.instant();
        String key = pair(email, ip);
        if (key == null) {
            return;
        }
        makeRoom(signedInFrom, now);
        signedInFrom.put(key, new Window(0, now.plus(TRUST_FOR)));
    }

    int trackedEntries() {
        return failuresByIp.size() + failuresByUnknownEmail.size() + signedInFrom.size();
    }

    private LockedException locked(Duration left) {
        return new LockedException("Too many wrong passwords. Try again in " + minutes(left)
                + ", or ask your admin to reset your password.");
    }

    private Window live(Map<String, Window> counters, String key, Instant now) {
        if (key == null) {
            return null;
        }
        Window w = counters.get(key);
        return w != null && w.endsAt().isAfter(now) ? w : null;
    }

    private void bump(Map<String, Window> counters, String key, Instant now) {
        if (key == null) {
            return;
        }
        makeRoom(counters, now);
        counters.compute(key, (k, w) -> w == null || !w.endsAt().isAfter(now)
                ? new Window(1, now.plus(LOCK_FOR))
                : new Window(w.count() + 1, w.endsAt()));
    }

    private static void makeRoom(Map<String, Window> counters, Instant now) {
        if (counters.size() < MAX_TRACKED) {
            return;
        }
        counters.values().removeIf(w -> !w.endsAt().isAfter(now));
        int excess = counters.size() - MAX_TRACKED * 9 / 10;
        if (excess > 0) {
            counters.entrySet().stream()
                    .sorted(Map.Entry.comparingByValue(Comparator.comparing(Window::endsAt)))
                    .limit(excess)
                    .map(Map.Entry::getKey)
                    .toList()
                    .forEach(counters::remove);
        }
    }

    private static String pair(String email, String ip) {
        return email == null || ip == null ? null : normalize(email) + "|" + ip;
    }

    private static String normalize(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String minutes(Instant now, Instant until) {
        return minutes(Duration.between(now, until));
    }

    private static String minutes(Duration left) {
        long mins = Math.max(1, (left.toSeconds() + 59) / 60);
        return mins + " minute" + (mins == 1 ? "" : "s");
    }
}
