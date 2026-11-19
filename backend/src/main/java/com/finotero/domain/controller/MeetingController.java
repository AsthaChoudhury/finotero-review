package com.finotero.domain.controller;

import com.finotero.domain.dto.meeting.MeetingRequest;
import com.finotero.domain.dto.meeting.MeetingResponse;
import com.finotero.domain.service.MeetingService;
import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/meetings")
public class MeetingController {

    private final MeetingService meetingService;

    public MeetingController(MeetingService meetingService) {
        this.meetingService = meetingService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<MeetingResponse>>> getMeetings(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(meetingService.getMeetings(
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser)),
                "Meetings retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<MeetingResponse>> createMeeting(
            @Valid @RequestBody MeetingRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        MeetingResponse m = meetingService.createMeeting(request, currentUser.getOrganizationId(),
                currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(m, "Meeting scheduled"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<MeetingResponse>> updateMeeting(
            @PathVariable UUID id,
            @Valid @RequestBody MeetingRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(meetingService.updateMeeting(id, request,
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser)), "Meeting updated"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteMeeting(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        meetingService.deleteMeeting(id, currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(null, "Meeting removed"));
    }

    private boolean isAdmin(UserPrincipal principal) {
        return principal.getRole() == UserRole.ADMIN;
    }
}
