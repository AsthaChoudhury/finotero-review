package com.finotero.domain.security;

import com.finotero.domain.entity.User;
import com.finotero.domain.repository.UserSessionRepository;
import java.time.OffsetDateTime;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.ApiResponse;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);

    private static final Set<String> TEMPORARY_PASSWORD_PATHS = Set.of(
            "/api/auth/me", "/api/auth/change-password", "/api/auth/logout");

    private final JwtUtils jwtUtils;
    private final ObjectMapper objectMapper;
    private final UserSessionRepository userSessionRepository;

    public JwtAuthenticationFilter(JwtUtils jwtUtils,
            ObjectMapper objectMapper, UserSessionRepository userSessionRepository) {
        this.jwtUtils = jwtUtils;
        this.objectMapper = objectMapper;
        this.userSessionRepository = userSessionRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        try {
            String jwt = parseJwt(request);
            JwtUtils.TokenClaims claims = jwt == null ? null : jwtUtils.readToken(jwt).orElse(null);
            User user = claims == null || claims.sessionId() == null ? null
                    : userSessionRepository.findUserOfLiveSession(claims.sessionId(), OffsetDateTime.now())
                            .filter(u -> u.getEmail().equalsIgnoreCase(claims.email()))
                            .orElse(null);
            if (user != null) {
                UUID sessionId = claims.sessionId();
                UserDetails userDetails = UserPrincipal.create(user);
                if (userDetails.isEnabled() && userDetails instanceof UserPrincipal p && p.isMustChangePassword()
                        && !TEMPORARY_PASSWORD_PATHS.contains(request.getRequestURI())) {
                    refuse(response, "Choose a new password to continue");
                    return;
                }
                if (userDetails.isEnabled()) {
                    if (userDetails instanceof UserPrincipal p) {
                        p.setSessionId(sessionId);
                    }
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            userDetails,
                            null,
                            userDetails.getAuthorities());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        } catch (Exception e) {
            log.error("Cannot set user authentication: {}", e.getMessage());
        }

        filterChain.doFilter(request, response);
    }

    private void refuse(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ApiResponse.error(message));
    }

    private String parseJwt(HttpServletRequest request) {
        String headerAuth = request.getHeader("Authorization");

        if (StringUtils.hasText(headerAuth) && headerAuth.startsWith("Bearer ")) {
            return headerAuth.substring(7);
        }

        return null;
    }
}
