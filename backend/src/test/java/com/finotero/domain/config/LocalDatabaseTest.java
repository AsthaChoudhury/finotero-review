package com.finotero.domain.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class LocalDatabaseTest {

    @Test
    void onlyThisMachineCountsAsLocal() {
        assertThat(LocalDatabase.isLocal("jdbc:postgresql://localhost:5432/finotero")).isTrue();
        assertThat(LocalDatabase.isLocal("jdbc:postgresql://127.0.0.1/finotero")).isTrue();
        assertThat(LocalDatabase.isLocal("jdbc:postgresql://db.abc.ap-south-1.rds.amazonaws.com:5432/finotero"))
                .isFalse();
        assertThat(LocalDatabase.isLocal("jdbc:postgresql://localhost.evil.com:5432/finotero")).isFalse();
        assertThat(LocalDatabase.isLocal(null)).isFalse();
    }
}
