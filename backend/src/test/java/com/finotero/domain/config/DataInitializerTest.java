package com.finotero.domain.config;

import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DataInitializerTest {

    private final OrganizationRepository orgs = mock(OrganizationRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);

    private DataInitializer initializer(String adminEmail) {
        return new DataInitializer(orgs, users, encoder, adminEmail, "",
                "jdbc:postgresql://db.internal:5432/finotero");
    }

    @Test
    void seedsOrganisationAndAdminIntoEmptyDatabase() {
        when(orgs.count()).thenReturn(0L);
        when(orgs.save(any(Organization.class))).thenAnswer(i -> i.getArgument(0));
        when(encoder.encode(anyString())).thenReturn("hash");

        initializer("Founder@Example.com ").run();

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("founder@example.com");
        assertThat(saved.getValue().getRole()).isEqualTo(UserRole.ADMIN);
        assertThat(saved.getValue().getMustChangePassword()).isTrue();
        verify(orgs).save(any(Organization.class));
    }

    @Test
    void doesNothingOnRestartWithSameAdmin() {
        when(orgs.count()).thenReturn(1L);
        when(users.findByEmail("admin@finotero.com")).thenReturn(Optional.of(new User()));

        initializer("admin@finotero.com").run();

        verify(orgs, never()).save(any());
        verify(users, never()).save(any());
    }

    @Test
    void changingAdminEmailLaterDoesNotCreateSecondOrganisation() {
        when(orgs.count()).thenReturn(1L);
        when(users.findByEmail("someone-new@finotero.com")).thenReturn(Optional.empty());

        initializer("someone-new@finotero.com").run();

        verify(orgs, never()).save(any());
        verify(users, never()).save(any());
    }
}
