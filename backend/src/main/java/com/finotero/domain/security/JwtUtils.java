package com.finotero.domain.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import com.finotero.domain.config.LocalDatabase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

@Component
public class JwtUtils {

    private static final Logger log = LoggerFactory.getLogger(JwtUtils.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    @Value("${app.jwt.secret:}")
    private String jwtSecret;

    @Value("${spring.datasource.url}")
    private String datasourceUrl;

    private SecretKey signingKey;

    @Value("${app.jwt.expiration-ms}")
    private long jwtExpirationMs;

    public String generateJwtToken(UserPrincipal userPrincipal, UUID sessionId) {
        return Jwts.builder()
                .subject(userPrincipal.getUsername())
                .claim("userId", userPrincipal.getId().toString())
                .claim("orgId",
                        userPrincipal.getOrganizationId() != null ? userPrincipal.getOrganizationId().toString() : null)
                .claim("role", userPrincipal.getRole().name())
                .claim("sid", java.util.Objects.requireNonNull(sessionId, "sessionId").toString())
                .issuedAt(new Date())
                .expiration(new Date((new Date()).getTime() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    public record TokenClaims(String email, UUID sessionId) {
    }

    public Optional<TokenClaims> readToken(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(token).getPayload();
            String sid = claims.get("sid", String.class);
            return Optional.of(new TokenClaims(claims.getSubject(), sid != null ? UUID.fromString(sid) : null));
        } catch (JwtException | IllegalArgumentException e) {
            log.error("Invalid JWT token: {}", e.getMessage());
            return Optional.empty();
        }
    }

    public String generateRefreshToken() {
        byte[] randomBytes = new byte[32];
        SECURE_RANDOM.nextBytes(randomBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
    }

    public String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    @PostConstruct
    void initSigningKey() {
        if (jwtSecret == null || jwtSecret.isBlank()) {
            if (!LocalDatabase.isLocal(datasourceUrl)) {
                throw new IllegalStateException("JWT_SECRET is not set. Generate one with: openssl rand -base64 48");
            }
            byte[] key = new byte[48];
            SECURE_RANDOM.nextBytes(key);
            signingKey = Keys.hmacShaKeyFor(key);
            log.warn("JWT_SECRET not set: using a random signing key for this local run");
            return;
        }
        signingKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(jwtSecret));
    }

    private SecretKey getSigningKey() {
        return signingKey;
    }
}
