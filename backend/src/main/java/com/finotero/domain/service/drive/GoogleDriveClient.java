package com.finotero.domain.service.drive;

import com.fasterxml.jackson.databind.JsonNode;
import com.finotero.domain.exception.GoogleDriveException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Component
public class GoogleDriveClient {

    private static final String API = "https://www.googleapis.com/drive/v3";
    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String FOLDER_MIME = "application/vnd.google-apps.folder";
    private static final Pattern DRIVE_ID = Pattern.compile("[A-Za-z0-9_-]+");
    private static final int PARENTS_PER_QUERY = 40;

    public record DriveFolder(String id, String url) {
    }

    public record DriveFile(String id, String name, String url, String parentId, OffsetDateTime createdAt) {
    }

    private final RestClient rest = RestClient.create();
    private final String clientId;
    private final String clientSecret;
    private final String refreshToken;
    private final String parentFolderId;

    private String accessToken;
    private Instant accessTokenExpiresAt = Instant.EPOCH;

    public GoogleDriveClient(@Value("${app.drive.client-id:}") String clientId,
            @Value("${app.drive.client-secret:}") String clientSecret,
            @Value("${app.drive.refresh-token:}") String refreshToken,
            @Value("${app.drive.parent-folder-id:}") String parentFolderId) {
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.refreshToken = refreshToken;
        this.parentFolderId = parentFolderId;
    }

    public boolean isConfigured() {
        return !clientId.isBlank() && !clientSecret.isBlank() && !refreshToken.isBlank();
    }

    public DriveFolder createFolder(String name, String parentId) {
        String parent = parentId != null ? parentId : parentFolderId.isBlank() ? null : parentFolderId;
        Map<String, Object> body = parent == null
                ? Map.of("name", name, "mimeType", FOLDER_MIME)
                : Map.of("name", name, "mimeType", FOLDER_MIME, "parents", List.of(parent));
        JsonNode created = call("create a folder", () -> rest.post()
                .uri(uri("/files", Map.of("fields", "id,webViewLink", "supportsAllDrives", "true")))
                .headers(h -> h.setBearerAuth(token()))
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode.class));
        return new DriveFolder(created.path("id").asText(), created.path("webViewLink").asText());
    }

    public boolean canAddFilesTo(String folderId) {
        if (folderId == null || !DRIVE_ID.matcher(folderId).matches()) {
            return false;
        }
        try {
            JsonNode f = rest.get()
                    .uri(uri("/files/" + folderId, Map.of(
                            "fields", "mimeType,trashed,capabilities/canAddChildren", "supportsAllDrives", "true")))
                    .headers(h -> h.setBearerAuth(token()))
                    .retrieve()
                    .body(JsonNode.class);
            return FOLDER_MIME.equals(f.path("mimeType").asText()) && !f.path("trashed").asBoolean()
                    && f.path("capabilities").path("canAddChildren").asBoolean();
        } catch (HttpClientErrorException.NotFound | HttpClientErrorException.Forbidden e) {
            return false;
        } catch (RestClientException e) {
            throw new GoogleDriveException("Couldn't open the folder on Google Drive: " + e.getMessage(), e);
        }
    }

    public void shareAsEditor(String folderId, String email, String message) {
        call("share the folder", () -> rest.post()
                .uri(uri("/files/" + checkedId(folderId) + "/permissions", Map.of(
                        "sendNotificationEmail", "true", "emailMessage", message, "supportsAllDrives", "true")))
                .headers(h -> h.setBearerAuth(token()))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("type", "user", "role", "writer", "emailAddress", email))
                .retrieve()
                .toBodilessEntity());
    }

    public List<DriveFile> listFilesIn(Collection<String> folderIds) {
        List<String> ids = folderIds.stream().map(GoogleDriveClient::checkedId).distinct().toList();
        List<DriveFile> out = new ArrayList<>();
        for (int i = 0; i < ids.size(); i += PARENTS_PER_QUERY) {
            String parents = ids.subList(i, Math.min(i + PARENTS_PER_QUERY, ids.size())).stream()
                    .map(id -> "'" + id + "' in parents").collect(Collectors.joining(" or "));
            String q = "(" + parents + ") and trashed = false and mimeType != '" + FOLDER_MIME + "'";
            String pageToken = null;
            do {
                Map<String, String> params = new HashMap<>(Map.of(
                        "q", q,
                        "fields", "nextPageToken,files(id,name,webViewLink,parents,createdTime)",
                        "orderBy", "createdTime desc",
                        "pageSize", "1000",
                        "supportsAllDrives", "true",
                        "includeItemsFromAllDrives", "true"));
                if (pageToken != null) {
                    params.put("pageToken", pageToken);
                }
                JsonNode page = call("list files", () -> rest.get()
                        .uri(uri("/files", params))
                        .headers(h -> h.setBearerAuth(token()))
                        .retrieve()
                        .body(JsonNode.class));
                for (JsonNode f : page.path("files")) {
                    for (JsonNode parent : f.path("parents")) {
                        out.add(new DriveFile(f.path("id").asText(), f.path("name").asText(),
                                f.path("webViewLink").asText(), parent.asText(),
                                OffsetDateTime.parse(f.path("createdTime").asText())));
                    }
                }
                pageToken = page.path("nextPageToken").isMissingNode() ? null : page.path("nextPageToken").asText();
            } while (pageToken != null);
        }
        return out;
    }

    private synchronized String token() {
        if (accessToken != null && Instant.now().isBefore(accessTokenExpiresAt.minusSeconds(60))) {
            return accessToken;
        }
        var form = new LinkedMultiValueMap<String, String>();
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("refresh_token", refreshToken);
        form.add("grant_type", "refresh_token");
        JsonNode res = call("sign in to Google", () -> rest.post()
                .uri(TOKEN_URL)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(JsonNode.class));
        accessToken = res.path("access_token").asText();
        accessTokenExpiresAt = Instant.now().plusSeconds(res.path("expires_in").asLong(3600));
        return accessToken;
    }

    private static URI uri(String path, Map<String, String> params) {
        UriComponentsBuilder b = UriComponentsBuilder.fromUriString(API + path);
        params.forEach(b::queryParam);
        return b.build().encode().toUri();
    }

    private static String checkedId(String id) {
        if (id == null || !DRIVE_ID.matcher(id).matches()) {
            throw new IllegalArgumentException("Not a Drive id: " + id);
        }
        return id;
    }

    private static <T> T call(String what, Supplier<T> call) {
        try {
            return call.get();
        } catch (RestClientException e) {
            throw new GoogleDriveException("Couldn't " + what + " on Google Drive: " + e.getMessage(), e);
        }
    }
}
