package com.finotero.domain.service.impl;

import com.finotero.domain.dto.deal.DealRequest;
import com.finotero.domain.dto.deal.DealResponse;
import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.Product;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.ApplicationRepository;
import com.finotero.domain.repository.CompanyRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.LenderRepository;
import com.finotero.domain.repository.ProductRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.DealService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class DealServiceImpl implements DealService {

    private final DealRepository dealRepository;
    private final ApplicationRepository applicationRepository;
    private final CompanyRepository companyRepository;
    private final UserRepository userRepository;
    private final LenderRepository lenderRepository;
    private final ProductRepository productRepository;

    public DealServiceImpl(DealRepository dealRepository,
            ApplicationRepository applicationRepository,
            CompanyRepository companyRepository,
            UserRepository userRepository,
            LenderRepository lenderRepository,
            ProductRepository productRepository) {
        this.dealRepository = dealRepository;
        this.applicationRepository = applicationRepository;
        this.companyRepository = companyRepository;
        this.userRepository = userRepository;
        this.lenderRepository = lenderRepository;
        this.productRepository = productRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DealResponse> getAllDeals(UUID orgId, UUID currentUserId, boolean isAdmin) {
        List<Deal> deals = isAdmin
                ? dealRepository.findAllByOrganizationId(orgId)
                : dealRepository.findAllMineOrUnassigned(orgId, currentUserId);
        return deals.stream().map(this::mapToResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public DealResponse getDealById(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id));
        assertVisible(deal, currentUserId, isAdmin);
        return mapToResponse(deal);
    }

    @Override
    @Transactional
    public DealResponse createDeal(DealRequest request, UUID orgId, UUID userId, boolean isAdmin) {
        Company company = companyRepository.findByIdAndOrganizationId(request.companyId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", request.companyId()));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        Deal deal = new Deal();
        deal.setOrganization(company.getOrganization());
        deal.setCompany(company);
        deal.setCreatedBy(currentUser);
        deal.setUpdatedBy(currentUser);

        mapRequestToEntity(request, deal, currentUser, orgId, company);
        if (!isAdmin) {
            assign(deal, currentUser, currentUser);
        }

        Deal saved = dealRepository.save(deal);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public DealResponse claimDeal(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id));
        User me = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        if (deal.getAssignedTo() != null) {
            if (deal.getAssignedTo().getId().equals(userId)) {
                return mapToResponse(deal);
            }
            throw new ConflictException("Already claimed by " + deal.getAssignedTo().getName());
        }
        if (dealRepository.claimIfUnassigned(id, orgId, userId, OffsetDateTime.now()) == 0) {
            throw new ConflictException("Someone else has just claimed this deal");
        }
        return mapToResponse(dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id)));
    }

    @Override
    @Transactional
    public DealResponse releaseDeal(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id));
        assertVisible(deal, userId, isAdmin);
        User me = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        assign(deal, null, me);
        deal.setUpdatedBy(me);
        return mapToResponse(dealRepository.save(deal));
    }

    private static void assign(Deal deal, User to, User by) {
        deal.setAssignedTo(to);
        deal.setAssignedBy(to == null ? null : by);
        deal.setAssignedAt(to == null ? null : OffsetDateTime.now());
    }

    @Override
    @Transactional
    public DealResponse updateDeal(UUID id, DealRequest request, UUID orgId, UUID currentUserId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id));
        assertVisible(deal, currentUserId, isAdmin);

        User currentUser = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", currentUserId));

        Company company = request.companyId().equals(deal.getCompany().getId())
                ? deal.getCompany()
                : companyRepository.findByIdAndOrganizationId(request.companyId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Company", "id", request.companyId()));

        UUID currentAssignee = deal.getAssignedTo() == null ? null : deal.getAssignedTo().getId();
        if (!isAdmin && !java.util.Objects.equals(currentAssignee, request.assignedToId())) {
            throw new AccessDeniedException("Only an admin can reassign a deal");
        }

        mapRequestToEntity(request, deal, currentUser, orgId, company);
        deal.setUpdatedBy(currentUser);

        Deal updated = dealRepository.save(deal);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void softDeleteDeal(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", id));
        assertVisible(deal, currentUserId, isAdmin);

        User currentUser = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", currentUserId));

        OffsetDateTime now = OffsetDateTime.now();
        applicationRepository.softDeleteByDealId(id, now);
        deal.setDeletedAt(now);
        deal.setUpdatedBy(currentUser);
        dealRepository.save(deal);
    }

    private void assertVisible(Deal deal, UUID currentUserId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        boolean assignedToCurrentUser = deal.getAssignedTo() != null
                && deal.getAssignedTo().getId().equals(currentUserId);
        if (!assignedToCurrentUser) {
            throw new AccessDeniedException("You are not assigned to this deal");
        }
    }

    private void mapRequestToEntity(DealRequest request, Deal deal, User currentUser, UUID orgId, Company company) {
        deal.setCompany(company);
        deal.setAmountRequested(request.amountRequested());
        deal.setReferrer(request.referrer());
        deal.setRenewalDate(request.renewalDate());
        deal.setRemarks(request.remarks());
        deal.setMandateDate(request.mandateDate());
        deal.setRenewalStatus(request.renewalStatus());
        deal.setCadence(request.cadence() != null ? request.cadence() : "off");
        deal.setLastStatusAt(request.lastStatusAt());
        deal.setMandateStatus(request.mandateStatus() != null ? request.mandateStatus() : "pending");
        deal.setMandateFeePct(request.mandateFeePct());
        deal.setMandateValidityMonths(request.mandateValidityMonths());
        deal.setMandateMinFee(request.mandateMinFee());
        deal.setMandateTrigger(request.mandateTrigger());
        deal.setMandateExclusive(request.mandateExclusive());
        deal.setMandateText(request.mandateText());
        deal.setMandateApprovedAt(request.mandateApprovedAt());
        deal.setMandateSentAt(request.mandateSentAt());
        deal.setMandateFwdAt(request.mandateFwdAt());

        if (request.existingLenderId() != null) {
            Lender lender = lenderRepository.findByIdAndOrganizationId(request.existingLenderId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", request.existingLenderId()));
            deal.setExistingLender(lender);
        } else {
            deal.setExistingLender(null);
        }

        if (request.productId() != null) {
            Product product = productRepository.findByIdAndOrganizationId(request.productId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Product", "id", request.productId()));
            deal.setProduct(product);
        } else {
            deal.setProduct(null);
        }

        if (request.assignedToId() != null) {
            if (deal.getAssignedTo() == null || !deal.getAssignedTo().getId().equals(request.assignedToId())) {
                User assignedTo = userRepository.findByIdAndOrganizationId(request.assignedToId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("User", "id", request.assignedToId()));
                deal.setAssignedTo(assignedTo);
                deal.setAssignedBy(currentUser);
                deal.setAssignedAt(OffsetDateTime.now());
            }
        } else {
            deal.setAssignedTo(null);
            deal.setAssignedBy(null);
            deal.setAssignedAt(null);
        }
    }

    private DealResponse mapToResponse(Deal deal) {
        return new DealResponse(
                deal.getId(),
                deal.getOrganization().getId(),
                deal.getCompany().getId(),
                deal.getCompany().getName(),
                deal.getExistingLender() != null ? deal.getExistingLender().getId() : null,
                deal.getAmountRequested(),
                deal.getProduct() != null ? deal.getProduct().getId() : null,
                deal.getReferrer(),
                deal.getRenewalDate(),
                deal.getRemarks(),
                deal.getDriveFolderId(),
                deal.getDriveFolderUrl(),
                deal.getAssignedTo() != null ? deal.getAssignedTo().getId() : null,
                deal.getAssignedAt(),
                deal.getAssignedBy() != null ? deal.getAssignedBy().getId() : null,
                deal.getMandateDate(),
                deal.getRenewalStatus(),
                deal.getCadence(),
                deal.getLastStatusAt(),
                deal.getMandateStatus(),
                deal.getMandateFeePct(),
                deal.getMandateValidityMonths(),
                deal.getMandateMinFee(),
                deal.getMandateTrigger(),
                deal.getMandateExclusive(),
                deal.getMandateText(),
                deal.getMandateApprovedAt(),
                deal.getMandateSentAt(),
                deal.getMandateFwdAt(),
                deal.getVersion(),
                deal.getCreatedAt(),
                deal.getUpdatedAt());
    }
}
