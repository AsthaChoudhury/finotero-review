package com.finotero.domain.config;

import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Base64;

@Component
@Order(1)
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;

    public DataInitializer(OrganizationRepository organizationRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.bootstrap.admin-email}") String adminEmail,
            @Value("${app.bootstrap.admin-password:}") String adminPassword,
            @Value("${spring.datasource.url}") String datasourceUrl) {
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = "admin".equals(adminPassword) && !LocalDatabase.isLocal(datasourceUrl) ? ""
                : adminPassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        // Seed only into an empty database. Checking for the admin's email instead would create a
        // second, empty workspace whenever ADMIN_EMAIL is changed after the first launch.
        if (organizationRepository.count() > 0) {
            if (userRepository.findByEmail(adminEmail).isEmpty()) {
                log.warn("ADMIN_EMAIL is {} but no such user exists. It is only used when the database is empty, "
                        + "so nothing was created. Add this person from the Team page instead.", adminEmail);
            } else {
                log.info("Workspace already set up. Skipping bootstrap seeding.");
            }
            return;
        }

        log.info("Seeding initial Organization and Admin User...");

        Organization org = new Organization();
        org.setName("Finotero");
        org = organizationRepository.save(org);

        User admin = new User();
        admin.setName("Finotero Admin");
        admin.setEmail(adminEmail.trim().toLowerCase(java.util.Locale.ROOT));
        String password = adminPassword;
        if (password == null || password.isBlank()) {
            byte[] bytes = new byte[18];
            new SecureRandom().nextBytes(bytes);
            password = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            log.warn("Generated initial admin password for {}: {} (it must be changed on first sign-in)", adminEmail, password);
        }
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setRole(UserRole.ADMIN);
        admin.setOrganization(org);
        admin.setIsActive(true);
        admin.setMustChangePassword(true);

        userRepository.save(admin);

        log.info("Successfully bootstrapped Finotero Organization and Admin user ({})", adminEmail);
    }
}