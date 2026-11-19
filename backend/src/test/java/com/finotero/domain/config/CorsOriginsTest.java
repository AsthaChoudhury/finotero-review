package com.finotero.domain.config;

import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CorsOriginsTest {

    @Test
    void tidiesSpacesTrailingSlashesCaseAndDuplicates() {
        assertThat(CorsOrigins.normalize(List.of(" https://CRM.Example.com/ ", "https://crm.example.com",
                "http://localhost:5173", "")))
                .containsExactly("https://crm.example.com", "http://localhost:5173");
    }

    @Test
    void rejectsValuesThatWouldSilentlyBreakSignIn() {
        for (String bad : List.of("crm.example.com", "https://crm.example.com/app", "*", "https://*.example.com",
                "ftp://crm.example.com")) {
            assertThatThrownBy(() -> CorsOrigins.normalize(List.of(bad)))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("CORS_ALLOWED_ORIGINS");
        }
    }

    @Test
    void rejectsEmpty() {
        assertThatThrownBy(() -> CorsOrigins.normalize(List.of(" ")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void loggingConfigurationStillAllowsAndBlocksCorrectly() {
        CorsConfiguration config = new CorsOrigins.LoggingCorsConfiguration();
        config.setAllowedOrigins(List.of("https://crm.example.com"));
        assertThat(config.checkOrigin("https://crm.example.com")).isEqualTo("https://crm.example.com");
        assertThat(config.checkOrigin("https://evil.example")).isNull();
    }
}
