package com.finotero.domain.service.impl;

import com.finotero.domain.dto.communication.CommunicationRequest;
import com.finotero.domain.dto.communication.CommunicationResponse;
import com.finotero.domain.entity.Application;
import com.finotero.domain.entity.Communication;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.CommunicationService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class CommunicationServiceImpl implements CommunicationService {

    private final CommunicationRepository communicationRepository;
    private final DealRepository dealRepository;
    private final ApplicationRepository applicationRepository;
    private final CompanyRepository companyRepository;
    private final LenderRepository lenderRepository;
    private final UserRepository userRepository;
    private final EmailSender emailSender;

    public CommunicationServiceImpl(CommunicationRepository communicationRepository, DealRepository dealRepository,
            ApplicationRepository applicationRepository, CompanyRepository companyRepository,
            LenderRepository lenderRepository, UserRepository userRepository, EmailSender emailSender) {
        this.communicationRepository = communicationRepository;
        this.dealRepository = dealRepository;
        this.applicationRepository = applicationRepository;
        this.companyRepository = companyRepository;
        this.lenderRepository = lenderRepository;
        this.userRepository = userRepository;
        this.emailSender = emailSender;
    }

    @Override
    public boolean canSendEmail() {
        return emailSender.isConfigured();
    }

    @Override
    @Transactional
    public CommunicationResponse sendEmail(CommunicationRequest r, UUID orgId, UUID userId, boolean isAdmin) {
        if (!"email".equals(r.channel())) {
            throw new BadRequestException("Only email can be sent from Finotero; WhatsApp opens on your phone");
        }
        Prepared p = prepare(r, orgId, userId, isAdmin);
        User sender = userRepository.findByIdAndOrganizationId(userId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        emailSender.send(r.recipient(), r.subject(), r.body(), sender.getName(), sender.getEmail());
        return save(p);
    }

    @Override
    @Transactional
    public CommunicationResponse log(CommunicationRequest r, UUID orgId, UUID userId, boolean isAdmin) {
        return save(prepare(r, orgId, userId, isAdmin));
    }

    private record Prepared(Communication communication, Deal deal) {
    }

    private Prepared prepare(CommunicationRequest r, UUID orgId, UUID userId, boolean isAdmin) {
        Application app = r.applicationId() == null ? null
                : applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(r.applicationId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Application", "id", r.applicationId()));
        UUID dealId = r.dealId() != null ? r.dealId() : app != null ? app.getDeal().getId() : null;
        Deal deal = dealId == null ? null
                : dealRepository.findByIdAndOrganizationId(dealId, orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", r.dealId()));
        if (deal != null && !isAdmin && (deal.getAssignedTo() == null || !deal.getAssignedTo().getId().equals(userId))) {
            throw new AccessDeniedException("You are not assigned to this deal");
        }
        UUID companyId = r.companyId() != null ? r.companyId() : deal != null ? deal.getCompany().getId() : null;
        if (companyId != null) {
            companyRepository.findByIdAndOrganizationId(companyId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Company", "id", companyId));
        }
        UUID lenderId = r.lenderId() != null ? r.lenderId()
                : app != null && app.getLender() != null ? app.getLender().getId() : null;
        if (lenderId != null) {
            lenderRepository.findByIdAndOrganizationId(lenderId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", lenderId));
        }

        Communication c = new Communication();
        c.setOrganizationId(orgId);
        c.setCompanyId(companyId);
        c.setDealId(dealId);
        c.setApplicationId(app == null ? null : app.getId());
        c.setLenderId(lenderId);
        c.setChannel(r.channel());
        c.setKind(r.kind());
        c.setRecipient(blankToNull(r.recipient()));
        c.setSubject(blankToNull(r.subject()));
        c.setBody(r.body());
        c.setCreatedBy(userId);
        return new Prepared(c, deal);
    }

    private CommunicationResponse save(Prepared p) {
        Communication c = communicationRepository.save(p.communication());
        if (p.deal() != null) {
            applySideEffects(c.getKind(), p.deal(), c.getCreatedAt());
        }
        return toResponse(c);
    }

    private void applySideEffects(String kind, Deal deal, OffsetDateTime at) {
        switch (kind) {
            case "status" -> deal.setLastStatusAt(at);
            case "mandate" -> {
                if (Set.of("pending", "drafted").contains(deal.getMandateStatus())) {
                    deal.setMandateStatus("sent");
                }
                deal.setMandateSentAt(at);
            }
            case "mandate_forward" -> deal.setMandateFwdAt(at);
            default -> {
                return;
            }
        }
        dealRepository.save(deal);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CommunicationResponse> forCompany(UUID companyId, UUID orgId, UUID userId, boolean isAdmin) {
        List<Communication> rows = communicationRepository.findForCompany(orgId, companyId);
        if (!isAdmin) {
            Set<UUID> myDeals = Set.copyOf(dealRepository.findAllMineOrUnassigned(orgId, userId).stream()
                    .filter(d -> d.getAssignedTo() != null).map(Deal::getId).toList());
            rows = rows.stream().filter(c -> userId.equals(c.getCreatedBy())
                    || (c.getDealId() != null && myDeals.contains(c.getDealId()))).toList();
        }
        return rows.stream().map(this::toResponse).toList();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private CommunicationResponse toResponse(Communication c) {
        return new CommunicationResponse(c.getId(), c.getChannel(), c.getKind(), c.getCompanyId(), c.getDealId(),
                c.getApplicationId(), c.getLenderId(), c.getRecipient(), c.getSubject(), c.getBody(),
                c.getCreatedBy(), c.getCreatedAt());
    }
}
