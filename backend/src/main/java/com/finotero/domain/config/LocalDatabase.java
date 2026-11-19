package com.finotero.domain.config;

import java.util.regex.Pattern;

public final class LocalDatabase {

    private static final Pattern LOCAL_HOST = Pattern.compile(
            "^jdbc:postgresql://(localhost|127\\.0\\.0\\.1|\\[::1])(:\\d+)?/.*");

    private LocalDatabase() {
    }

    public static boolean isLocal(String jdbcUrl) {
        return jdbcUrl != null && LOCAL_HOST.matcher(jdbcUrl.trim()).matches();
    }
}
