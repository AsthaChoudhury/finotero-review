package com.finotero.domain.service.impl;

import com.finotero.domain.dto.meeting.MeetingRequest;
import com.finotero.domain.dto.meeting.MeetingResponse;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.Meeting;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.MeetingService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class MeetingServiceImpl implements MeetingService {

    private final MeetingRepository meetingRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final DealRepository dealRepository;
    private final LenderRepository lenderRepository;

    public MeetingServiceImpl(MeetingRepository meetingRepository, OrganizationRepository organizationRepository,
            UserRepository userRepository, DealRepository dealRepository, LenderRepository lenderRepository) {
        this.meetingRepository = meetingRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.dealRepository = dealRepository;
        this.lenderRepository = lenderRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<MeetingResponse> getMeetings(UUID orgId, UUID userId, boolean isAdmin) {
        List<Meeting> rows = isAdmin
                ? meetingRepository.findAllActive(orgId)
                : meetingRepository.findAllActiveForUser(orgId, userId);
        return rows.stream().map(this::toResponse).toList();
    }

    @Override
    @Transactional
    public MeetingResponse createMeeting(MeetingRequest request, UUID orgId, UUID userId, boolean isAdmin) {
        Meeting m = new Meeting();
        m.setOrganization(organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId)));
        m.setCreatedBy(userRepository.findByIdAndOrganizationId(userId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId)));
        apply(request, m, orgId, userId, isAdmin);
        return toResponse(meetingRepository.save(m));
    }

    @Override
    @Transactional
    public MeetingResponse updateMeeting(UUID id, MeetingRequest request, UUID orgId, UUID userId, boolean isAdmin) {
        Meeting m = findEditable(id, orgId, userId, isAdmin);
        apply(request, m, orgId, userId, isAdmin);
        return toResponse(meetingRepository.save(m));
    }

    @Override
    @Transactional
    public void deleteMeeting(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Meeting m = findEditable(id, orgId, userId, isAdmin);
        m.setDeletedAt(OffsetDateTime.now());
        meetingRepository.save(m);
    }

    private Meeting findEditable(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Meeting m = meetingRepository.findActive(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Meeting", "id", id));
        if (!isAdmin && !m.getCreatedBy().getId().equals(userId)) {
            throw new AccessDeniedException("Only the person who scheduled this can change it");
        }
        return m;
    }

    private void apply(MeetingRequest r, Meeting m, UUID orgId, UUID userId, boolean isAdmin) {
        m.setTitle(r.title().trim());
        m.setMeetingAt(r.meetingAt());
        m.setKind(r.kind() == null ? "meeting" : r.kind());
        m.setNote(blankToNull(r.note()));
        m.setLink(blankToNull(r.link()));
        if (r.dealId() != null) {
            Deal deal = dealRepository.findByIdAndOrganizationId(r.dealId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", r.dealId()));
            if (!isAdmin && (deal.getAssignedTo() == null || !deal.getAssignedTo().getId().equals(userId))) {
                throw new AccessDeniedException("You are not assigned to this deal");
            }
            m.setDeal(deal);
        } else {
            m.setDeal(null);
        }
        m.setLender(r.lenderId() == null ? null
                : lenderRepository.findByIdAndOrganizationId(r.lenderId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", r.lenderId())));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private MeetingResponse toResponse(Meeting m) {
        Deal deal = m.getDeal();
        return new MeetingResponse(m.getId(), m.getKind(), m.getTitle(), m.getNote(), m.getLink(), m.getMeetingAt(),
                deal == null ? null : deal.getId(),
                deal == null ? null : deal.getCompany().getId(),
                deal == null ? null : deal.getCompany().getName(),
                m.getLender() == null ? null : m.getLender().getId(),
                m.getLender() == null ? null : m.getLender().getName(),
                m.getCreatedBy().getId(), m.getCreatedAt());
    }
}
