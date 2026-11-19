package com.finotero.domain.service.importing;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class LenderNameMatchTest {

    @Test
    void differentKindsOfLenderWithTheSameBrandAreDifferentLenders() {
        assertThat(RowResolver.sameLender("Axis Bank", "Axis Finance")).isFalse();
        assertThat(RowResolver.sameLender("Aditya Birla Capital", "Aditya Birla Finance")).isFalse();
        assertThat(RowResolver.sameLender("Bajaj Finance", "Bajaj Housing Finance")).isFalse();
        assertThat(RowResolver.sameLender("Tata Capital", "Tata Bank")).isFalse();
    }

    @Test
    void theSameLenderWrittenDifferentlyStillMatches() {
        assertThat(RowResolver.sameLender("HDFC", "HDFC Bank")).isTrue();
        assertThat(RowResolver.sameLender("HDFC Bank Ltd.", "hdfc  bank")).isTrue();
        assertThat(RowResolver.sameLender("Axis Bank Limited", "AXIS BANK")).isTrue();
        assertThat(RowResolver.sameLender("ICICI Enhancement", "ICICI Bank")).isTrue();
        assertThat(RowResolver.sameLender("Kotak", "Kotak Mahindra Bank")).isFalse();
    }

    @Test
    void blanksNeverMatch() {
        assertThat(RowResolver.sameLender("", "")).isFalse();
        assertThat(RowResolver.sameLender(null, "HDFC Bank")).isFalse();
    }
}
