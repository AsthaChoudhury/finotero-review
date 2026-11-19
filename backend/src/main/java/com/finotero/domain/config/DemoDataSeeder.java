package com.finotero.domain.config;

import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.disbursement.DisbursementRequest;
import com.finotero.domain.dto.document.CompanyDocumentRequest;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.meeting.MeetingRequest;
import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.entity.*;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Component
@Profile("demo")
@Order(3)
public class DemoDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);
    private static final String DEMO_PASSWORD = "demo1234";

    private static final List<ApplicationStatus> MAIN_LINE = List.of(
            ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN, ApplicationStatus.FEEDBACK,
            ApplicationStatus.PD, ApplicationStatus.SANCTION, ApplicationStatus.TS, ApplicationStatus.DISBPEND,
            ApplicationStatus.DISBURSED);

    private final String adminEmail;
    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final DealRepository dealRepository;
    private final ApplicationRepository applicationRepository;
    private final DocChecklistItemRepository checklistRepository;
    private final ProductRepository productRepository;
    private final LenderRepository lenderRepository;
    private final PasswordEncoder passwordEncoder;
    private final CompanyService companyService;
    private final LenderService lenderService;
    private final ProductService productService;
    private final ApplicationService applicationService;
    private final DisbursementService disbursementService;
    private final LeadService leadService;
    private final MeetingService meetingService;
    private final CompanyDocumentService companyDocumentService;
    private final Clock clock;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager em;

    public DemoDataSeeder(@Value("${app.bootstrap.admin-email}") String adminEmail, UserRepository userRepository,
            CompanyRepository companyRepository, DealRepository dealRepository,
            ApplicationRepository applicationRepository, DocChecklistItemRepository checklistRepository,
            ProductRepository productRepository, LenderRepository lenderRepository,
            PasswordEncoder passwordEncoder, CompanyService companyService, LenderService lenderService,
            ProductService productService, ApplicationService applicationService,
            DisbursementService disbursementService, LeadService leadService, MeetingService meetingService,
            CompanyDocumentService companyDocumentService, Clock clock) {
        this.adminEmail = adminEmail;
        this.userRepository = userRepository;
        this.companyRepository = companyRepository;
        this.dealRepository = dealRepository;
        this.applicationRepository = applicationRepository;
        this.checklistRepository = checklistRepository;
        this.productRepository = productRepository;
        this.lenderRepository = lenderRepository;
        this.passwordEncoder = passwordEncoder;
        this.companyService = companyService;
        this.lenderService = lenderService;
        this.productService = productService;
        this.applicationService = applicationService;
        this.disbursementService = disbursementService;
        this.leadService = leadService;
        this.meetingService = meetingService;
        this.companyDocumentService = companyDocumentService;
        this.clock = clock;
    }

    private record FileSpec(String lender, ApplicationStatus stage, long logged, Long sanctioned,
            Integer loginDaysAgo, Integer outcomeDaysAgo, int stageDaysAgo, String nextAction, Integer nextInDays,
            long[] tranches) {
    }

    private record CustomerSpec(String name, EntityType type, String email, String phone, String product,
            long amount, String agent, String cadence, Integer renewalInDays, String referrer, int createdDaysAgo,
            int docsInHand, List<FileSpec> files) {
    }

    private static FileSpec file(String lender, ApplicationStatus stage, long logged, Long sanctioned,
            Integer loginDaysAgo, Integer outcomeDaysAgo, int stageDaysAgo, String nextAction, Integer nextInDays,
            long... tranches) {
        return new FileSpec(lender, stage, logged, sanctioned, loginDaysAgo, outcomeDaysAgo, stageDaysAgo, nextAction,
                nextInDays, tranches);
    }

    private static final long L = 100_000;

    private static final List<CustomerSpec> CUSTOMERS = List.of(
            new CustomerSpec("Meridian Textiles Pvt Ltd", EntityType.PRIVATE_LIMITED_COMPANY, "accounts@meridiantex.in",
                    "9820012345", "TL", 250 * L, "riya", "weekly", 120, "CA Suresh Iyer", 75, 12, List.of(
                            file("HDFC Bank", ApplicationStatus.DISBURSED, 250 * L, 220 * L, 60, 38, 20, null, null,
                                    120 * L, 100 * L),
                            file("ICICI Bank", ApplicationStatus.REJECTED, 250 * L, null, 58, 30, 30, null, null),
                            file("Axis Bank", ApplicationStatus.SANCTION, 250 * L, 240 * L, 55, 9, 9,
                                    "Share sanction terms with customer", 1))),
            new CustomerSpec("Sharma Agro Traders", EntityType.SOLE_PROPRIETORSHIP, "sharma.agro@gmail.com",
                    "9876501234", "CC", 80 * L, "arjun", "fortnight", 25, "Direct", 50, 4, List.of(
                            file("Bajaj Finserv", ApplicationStatus.QUERIES, 80 * L, null, 21, null, 12,
                                    "Send 6-month bank statement", -2),
                            file("Kotak Mahindra Bank", ApplicationStatus.LOGIN, 80 * L, null, 6, null, 6,
                                    "Chase credit for feedback", 2))),
            new CustomerSpec("Zenith Foods LLP", EntityType.PARTNERSHIP_FIRM_LLP, "finance@zenithfoods.co.in",
                    "9811122233", "WCDL", 150 * L, "riya", "off", null, "Referral - HDFC RM", 40, 9, List.of(
                            file("HDFC Bank", ApplicationStatus.TS, 150 * L, 140 * L, 34, 12, 4,
                                    "Get term sheet signed", 3),
                            file("Tata Capital", ApplicationStatus.PD, 150 * L, null, 30, null, 5,
                                    "PD call Thursday", 2))),
            new CustomerSpec("Bright Agro Industries Pvt Ltd", EntityType.PRIVATE_LIMITED_COMPANY, null, "9900011122",
                    "LAP", 300 * L, "arjun", "monthly", null, "IndiaMART", 30, 3, List.of(
                            file("Axis Bank", ApplicationStatus.DOCS, 300 * L, null, null, null, 14, null, null),
                            file("ICICI Bank", ApplicationStatus.DOCS, 300 * L, null, null, null, 14, null, null))),
            new CustomerSpec("Krishna Steel Works", EntityType.SOLE_PROPRIETORSHIP, "krishnasteel@yahoo.com",
                    "9822233344", "TL", 60 * L, null, "off", 70, "Direct", 20, 0, List.of(
                            file("Bajaj Finserv", ApplicationStatus.MEETING, 60 * L, null, null, null, 18, null, null))),
            new CustomerSpec("Orbit Pharma Pvt Ltd", EntityType.PRIVATE_LIMITED_COMPANY, "cfo@orbitpharma.in",
                    "9833344455", "WCDL", 200 * L, "riya", "3day", null, "CA Meera Nair", 90, 14, List.of(
                            file("Kotak Mahindra Bank", ApplicationStatus.DISBURSED, 200 * L, 200 * L, 80, 55, 45,
                                    null, null, 200 * L),
                            file("Tata Capital", ApplicationStatus.DISBPEND, 150 * L, 150 * L, 40, 15, 6,
                                    "Chase disbursement", 0))),
            new CustomerSpec("Sunrise Logistics", EntityType.PARTNERSHIP_FIRM_LLP, "ops@sunriselogistics.in",
                    "9844455566", "TL", 120 * L, "arjun", "weekly", null, "Direct", 35, 7, List.of(
                            file("HDFC Bank", ApplicationStatus.HOLD, 120 * L, null, 25, null, 10, null, null),
                            file("Axis Bank", ApplicationStatus.CUSTREJ, 120 * L, 110 * L, 24, 8, 8, null, null))),
            new CustomerSpec("Nova Electricals", EntityType.SOLE_PROPRIETORSHIP, "nova.elec@gmail.com", "9855566677",
                    "CC", 45 * L, null, "off", null, "Walk-in", 3, 0, List.of()));

    @Override
    @Transactional
    public void run(String... args) {
        User admin = userRepository.findByEmail(adminEmail).orElse(null);
        if (admin == null) {
            log.warn("Demo data: no admin {} yet, skipping", adminEmail);
            return;
        }
        UUID orgId = admin.getOrganization().getId();
        if (!companyRepository.findAllByOrganizationId(orgId).isEmpty()) {
            log.info("Demo data: organisation already has customers, leaving it alone");
            return;
        }
        log.info("Seeding demo data…");
        LocalDate today = LocalDate.now(clock);
        OffsetDateTime now = OffsetDateTime.now(clock);

        Map<String, User> agents = new HashMap<>();
        agents.put("riya", agent(admin.getOrganization(), "Riya Sharma", "riya@finotero.com"));
        agents.put("arjun", agent(admin.getOrganization(), "Arjun Mehta", "arjun@finotero.com"));

        Map<String, UUID> products = new LinkedHashMap<>();
        for (String[] p : new String[][] { { "TL", "Term Loan" }, { "CC", "Cash Credit" },
                { "WCDL", "Working Capital Demand Loan" }, { "LAP", "Loan Against Property" } }) {
            products.put(p[0], productService.createProduct(new ProductRequest(p[0], p[1], true), orgId).id());
        }

        Map<String, UUID> lenders = new LinkedHashMap<>();
        lenders.put("HDFC Bank", lender(orgId, admin, "HDFC Bank", "Rahul Verma", "rahul.verma@hdfcbank.example",
                "0.75", "live", today.minusMonths(11), 12));
        lenders.put("ICICI Bank", lender(orgId, admin, "ICICI Bank", "Neha Kapoor", "neha.k@icici.example", "0.60",
                "signed", today.minusMonths(3), 12));
        lenders.put("Axis Bank", lender(orgId, admin, "Axis Bank", "Vikram Rao", null, "0.50", "sent", null, null));
        lenders.put("Bajaj Finserv", lender(orgId, admin, "Bajaj Finserv", "Pooja Shah", "pooja.shah@bajaj.example",
                "1.00", "live", today.minusMonths(6), 24));
        lenders.put("Tata Capital", lender(orgId, admin, "Tata Capital", null, null, null, "pending", null, null));
        lenders.put("Kotak Mahindra Bank", lender(orgId, admin, "Kotak Mahindra Bank", "Anil Desai",
                "anil.desai@kotak.example", "0.65", "live", today.minusMonths(12).plusDays(20), 12));

        List<DocChecklistItem> checklist = checklistRepository.findAllByOrganizationId(orgId);
        Map<String, UUID> dealByCompany = new HashMap<>();

        for (CustomerSpec c : CUSTOMERS) {
            UUID companyId = companyService.createCompany(new CompanyRequest(c.name(), c.type(), c.email(), c.phone()),
                    orgId, admin.getId()).id();
            Company company = companyRepository.findById(companyId).orElseThrow();

            Deal deal = new Deal();
            deal.setOrganization(admin.getOrganization());
            deal.setCompany(company);
            deal.setProduct(productRepository.getReferenceById(products.get(c.product())));
            deal.setAmountRequested(BigDecimal.valueOf(c.amount()));
            deal.setReferrer(c.referrer());
            deal.setCadence(c.cadence());
            if (!"off".equals(c.cadence())) {
                deal.setLastStatusAt(now.minusDays(c.createdDaysAgo() % 9 + 2));
            }
            if (c.renewalInDays() != null) {
                deal.setRenewalDate(today.plusDays(c.renewalInDays()));
                deal.setExistingLender(lenderRepository.getReferenceById(lenders.get("HDFC Bank")));
            }
            if (c.agent() != null) {
                deal.setAssignedTo(agents.get(c.agent()));
                deal.setAssignedAt(now.minusDays(c.createdDaysAgo()));
            }
            if (!c.files().isEmpty()) {
                deal.setMandateStatus("signed");
                deal.setMandateDate(today.minusDays(c.createdDaysAgo() - 2));
                deal.setMandateFeePct(new BigDecimal("1.00"));
                deal.setMandateValidityMonths(c.createdDaysAgo() > 80 ? 3 : 6);
            }
            deal = dealRepository.save(deal);
            dealByCompany.put(c.name(), deal.getId());
            em.flush();
            OffsetDateTime created = now.minusDays(c.createdDaysAgo());
            em.createNativeQuery("UPDATE companies SET created_at = ?1 WHERE id = ?2")
                    .setParameter(1, created).setParameter(2, companyId).executeUpdate();
            em.createNativeQuery("UPDATE deals SET created_at = ?1 WHERE id = ?2")
                    .setParameter(1, created).setParameter(2, deal.getId()).executeUpdate();

            for (FileSpec f : c.files()) {
                seedFile(deal, f, products.get(c.product()), lenders.get(f.lender()), orgId, admin, today, now);
            }

            checklist.stream()
                    .filter(i -> i.getEntityType() == c.type() && !Boolean.FALSE.equals(i.getIsActive()))
                    .limit(c.docsInHand())
                    .forEach(i -> companyDocumentService.upsertDocument(companyId, i.getId(),
                            new CompanyDocumentRequest(i.getDocName().length() % 5 == 0 ? "SENT" : "RECEIVED", null,
                                    null, null),
                            orgId, admin.getId(), true));
        }

        seedLeads(orgId, admin, agents, products, today);
        seedMeetings(orgId, admin, dealByCompany, lenders, today);

        log.info("Demo data ready: {} customers, 6 lenders, 4 products, 2 agents (riya@finotero.com, "
                + "arjun@finotero.com / {}), leads and meetings", CUSTOMERS.size(), DEMO_PASSWORD);
    }

    private void seedFile(Deal deal, FileSpec f, UUID productId, UUID lenderId, UUID orgId, User admin,
            LocalDate today, OffsetDateTime now) {
        ApplicationResponseDto app = applicationService.createApplication(new CreateApplicationRequestDto(
                deal.getId(), lenderId, productId, BigDecimal.valueOf(f.logged()), null, null, null),
                orgId, admin.getId(), true);
        for (ApplicationStatus s : pathTo(f.stage())) {
            applicationService.changeStatus(app.id(), new ChangeApplicationStatusRequestDto(s, "Demo data"), orgId,
                    admin.getId(), true);
        }
        Application a = applicationRepository.findById(app.id()).orElseThrow();
        if (f.sanctioned() != null) {
            a.setSanctionedAmount(BigDecimal.valueOf(f.sanctioned()));
            applicationRepository.save(a);
        }
        int daysAgo = f.stageDaysAgo();
        for (long t : f.tranches()) {
            disbursementService.addDisbursement(app.id(),
                    new DisbursementRequest(today.minusDays(daysAgo), BigDecimal.valueOf(t),
                            "UTR" + (100000 + Math.abs(app.id().hashCode() % 900000))),
                    orgId, admin.getId(), true);
            daysAgo = Math.max(0, daysAgo - 7);
        }
        a = applicationRepository.findById(app.id()).orElseThrow();
        a.setLoginDate(f.loginDaysAgo() == null ? null : today.minusDays(f.loginDaysAgo()));
        a.setOutcomeDate(f.outcomeDaysAgo() == null ? null : today.minusDays(f.outcomeDaysAgo()));
        a.setStageAt(now.minusDays(f.stageDaysAgo()));
        a.setNextAction(f.nextAction());
        a.setNextActionDate(f.nextInDays() == null ? null : today.plusDays(f.nextInDays()));
        if (f.stage() == ApplicationStatus.REJECTED) {
            a.setLenderRemarks("Declined: leverage above policy");
        }
        applicationRepository.save(a);
    }

    private static List<ApplicationStatus> pathTo(ApplicationStatus target) {
        switch (target) {
            case MEETING:
                return List.of();
            case REJECTED:
                return List.of(ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN,
                        ApplicationStatus.REJECTED);
            case CUSTREJ:
                return List.of(ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN,
                        ApplicationStatus.FEEDBACK, ApplicationStatus.PD, ApplicationStatus.SANCTION,
                        ApplicationStatus.CUSTREJ);
            case HOLD:
                return List.of(ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN,
                        ApplicationStatus.HOLD);
            case QUERIES:
                return List.of(ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN,
                        ApplicationStatus.QUERIES);
            default:
                return MAIN_LINE.subList(0, MAIN_LINE.indexOf(target) + 1);
        }
    }

    private void seedLeads(UUID orgId, User admin, Map<String, User> agents, Map<String, UUID> products,
            LocalDate today) {
        Object[][] leads = {
                { "Rohit Bansal", "Bansal Packaging", "9811100001", "NEW", "riya", "TL", 1, "From trade fair" },
                { "Anita Joshi", "Joshi Exports", "9811100002", "CONTACTED", "riya", "WCDL", 0, "Wants call after 5pm" },
                { "Farhan Qureshi", "Qureshi Motors", "9811100003", "INTERESTED", "arjun", "LAP", -1,
                        "Property in Andheri, 2 Cr" },
                { "Deepa Menon", "Menon Textiles", "9811100004", "QUALIFIED", "arjun", "CC", 3, "Ready to share docs" },
                { "Karan Gill", null, "9811100005", "NEW", null, null, null, "Website enquiry" },
                { "Sonal Rao", "Rao Dairy", "9811100006", "JUNK", "riya", null, null, "Not looking for credit" },
        };
        for (Object[] l : leads) {
            User owner = l[4] == null ? null : agents.get((String) l[4]);
            leadService.createLead(new LeadRequest((String) l[0], (String) l[1], (String) l[2], null, "Demo",
                    l[5] == null ? null : products.get((String) l[5]), (String) l[3],
                    owner == null ? null : owner.getId(), (String) l[7],
                    l[6] == null ? null : today.plusDays((Integer) l[6]).atTime(12, 0).atOffset(ZoneOffset.UTC), null),
                    orgId, admin.getId(), true);
        }
    }

    private void seedMeetings(UUID orgId, User admin, Map<String, UUID> dealByCompany, Map<String, UUID> lenders,
            LocalDate today) {
        ZoneId zone = clock.getZone();
        meetingService.createMeeting(new MeetingRequest("Meeting — Zenith Foods term sheet",
                today.plusDays(1).atTime(16, 0).atZone(zone).toOffsetDateTime(), "meeting",
                "Walk through TS conditions", null, dealByCompany.get("Zenith Foods LLP"), lenders.get("HDFC Bank")),
                orgId, admin.getId(), true);
        meetingService.createMeeting(new MeetingRequest("Call — Sharma Agro bank statements",
                today.atTime(18, 30).atZone(zone).toOffsetDateTime(), "call", null, null,
                dealByCompany.get("Sharma Agro Traders"), null), orgId, admin.getId(), true);
        meetingService.createMeeting(new MeetingRequest("Visit — Bright Agro factory",
                today.plusDays(3).atTime(11, 0).atZone(zone).toOffsetDateTime(), "visit", "Collect pending KYC",
                null, dealByCompany.get("Bright Agro Industries Pvt Ltd"), null), orgId, admin.getId(), true);
        meetingService.createMeeting(new MeetingRequest("Send monthly MIS to partners",
                today.plusDays(5).atTime(10, 0).atZone(zone).toOffsetDateTime(), "task", null, null, null, null),
                orgId, admin.getId(), true);
    }

    private User agent(Organization org, String name, String email) {
        return userRepository.findByEmail(email).orElseGet(() -> {
            User u = new User();
            u.setOrganization(org);
            u.setName(name);
            u.setEmail(email);
            u.setPasswordHash(passwordEncoder.encode(DEMO_PASSWORD));
            u.setRole(UserRole.AGENT);
            u.setIsActive(true);
            u.setMustChangePassword(false);
            return userRepository.save(u);
        });
    }

    private UUID lender(UUID orgId, User admin, String name, String spoc, String email, String payout,
            String agrStatus, LocalDate agrDate, Integer validityMonths) {
        return lenderService.createLender(new LenderRequest(name, spoc, email,
                payout == null ? null : new BigDecimal(payout), agrStatus, null, agrDate, validityMonths, null, null,
                null), orgId, admin.getId()).id();
    }

}
