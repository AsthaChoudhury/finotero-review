package com.finotero.domain.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.cors.CorsConfiguration;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Reads CORS_ALLOWED_ORIGINS defensively. A wrong value doesn't fail in an obvious way: every browser
 * request (including sign-in) gets a bare 403 while curl/Postman keep working. So bad values stop
 * startup with a clear message, harmless typos are tidied, and rejected origins are logged by name.
 */
public final class CorsOrigins {

    private static final Logger log = LoggerFactory.getLogger(CorsOrigins.class);
    private static final Pattern ORIGIN = Pattern.compile("^https?://[a-z0-9.-]+(:\\d{1,5})?$");

    private CorsOrigins() {
    }

    /** Trims spaces and trailing slashes, lower-cases, and rejects anything that isn't scheme://host[:port]. */
    public static List<String> normalize(List<String> raw) {
        List<String> out = new ArrayList<>();
        for (String value : raw == null ? List.<String>of() : raw) {
            if (value == null) {
                continue;
            }
            String origin = value.trim().toLowerCase(Locale.ROOT);
            while (origin.endsWith("/")) {
                origin = origin.substring(0, origin.length() - 1);
            }
            if (origin.isEmpty()) {
                continue;
            }
            if (!ORIGIN.matcher(origin).matches()) {
                throw new IllegalStateException("CORS_ALLOWED_ORIGINS has an invalid entry '" + value.trim()
                        + "'. Use the exact address users open in the browser, e.g. https://crm.example.com "
                        + "(scheme and host, optional port, no path, no wildcards). Separate several with commas.");
            }
            if (!out.contains(origin)) {
                out.add(origin);
            }
        }
        if (out.isEmpty()) {
            throw new IllegalStateException("CORS_ALLOWED_ORIGINS is empty. Set it to the address users open in the "
                    + "browser, e.g. https://crm.example.com");
        }
        return List.copyOf(out);
    }

    /** CorsConfiguration that logs each rejected origin once, so a misconfiguration is obvious in the logs. */
    static final class LoggingCorsConfiguration extends CorsConfiguration {

        private static final int MAX_LOGGED = 50;
        private final Set<String> logged = ConcurrentHashMap.newKeySet();

        @Override
        public String checkOrigin(String requestOrigin) {
            String allowed = super.checkOrigin(requestOrigin);
            if (allowed == null && requestOrigin != null && logged.size() < MAX_LOGGED && logged.add(requestOrigin)) {
                log.warn("Blocked a browser request from origin {}: it isn't in CORS_ALLOWED_ORIGINS {}. If this is "
                        + "the address users open, add it there and restart.", requestOrigin, getAllowedOrigins());
            }
            return allowed;
        }
    }
}
