package com.finotero.domain.service;

import com.finotero.domain.dto.meeting.MeetingRequest;
import com.finotero.domain.dto.meeting.MeetingResponse;

import java.util.List;
import java.util.UUID;

public interface MeetingService {
    List<MeetingResponse> getMeetings(UUID orgId, UUID userId, boolean isAdmin);

    MeetingResponse createMeeting(MeetingRequest request, UUID orgId, UUID userId, boolean isAdmin);

    MeetingResponse updateMeeting(UUID id, MeetingRequest request, UUID orgId, UUID userId, boolean isAdmin);

    void deleteMeeting(UUID id, UUID orgId, UUID userId, boolean isAdmin);
}
