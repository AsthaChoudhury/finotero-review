package com.finotero.domain.service.importing;

import com.finotero.domain.dto.importing.ImportIssue;
import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.LenderAlias;
import com.finotero.domain.entity.Product;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.ImportRowStatus;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

public final class RowResolver {

    private RowResolver() {
    }

    public static final Set<String> BLANK_LENDER_TOKENS = Set.of("-", "unassigned", "na", "n/a", "none", "tbd");

    public record Context(List<Company> companies, List<Lender> lenders, List<LenderAlias> aliases,
            List<Product> products, List<User> users) {
    }

    public record Result(
            Company matchedCompany,
            String dealGroupKey,
            Lender matchedLender,
            Product matchedProduct,
            ApplicationStatus mappedStatus,
            User matchedAssignedUser,
            List<ImportIssue> issues,
            ImportRowStatus rowStatus) {
    }

    public static Result resolve(ParsedRow row, Context ctx) {
        List<ImportIssue> issues = new ArrayList<>();

        if (isBlank(row.companyNameRaw)) {
            issues.add(new ImportIssue("MISSING_COMPANY", "Row has no company/customer name"));
            return new Result(null, null, null, null, null, null, issues, ImportRowStatus.ERROR);
        }
        if (row.hasOnlyCompanyName()) {
            issues.add(new ImportIssue("EMPTY_ROW", "Row has only a customer name and nothing else"));
            return new Result(null, null, null, null, null, null, issues, ImportRowStatus.ERROR);
        }

        Company matchedCompany = ctx.companies().stream()
                .filter(c -> c.getName().equalsIgnoreCase(row.companyNameRaw.trim()))
                .findFirst().orElse(null);

        String dealGroupKey = normalize(row.companyNameRaw) + "|"
                + (row.amountRequested == null ? "" : row.amountRequested.stripTrailingZeros().toPlainString())
                + "|" + normalize(row.fiPlanRaw);

        Lender matchedLender = null;
        if (!isBlank(row.lenderRaw) && !BLANK_LENDER_TOKENS.contains(normalize(row.lenderRaw))) {
            matchedLender = resolveLender(row.lenderRaw, ctx, issues);
        }

        Product matchedProduct = null;
        if (!isBlank(row.productRaw)) {
            matchedProduct = ctx.products().stream()
                    .filter(p -> p.getName().equalsIgnoreCase(row.productRaw.trim())
                            || p.getCode().equalsIgnoreCase(row.productRaw.trim()))
                    .findFirst().orElse(null);
        }

        ApplicationStatus mappedStatus = null;
        if (!isBlank(row.statusRaw)) {
            StatusMapper.Mapping mapping = StatusMapper.lookup(row.statusRaw);
            if (mapping == null) {
                issues.add(new ImportIssue("UNKNOWN_STATUS",
                        "Unrecognized status '" + row.statusRaw + "' — will default to Meeting Pending unless set manually"));
            } else {
                mappedStatus = mapping.status();
                if (mapping.confidence() == StatusMapper.Confidence.APPROXIMATE) {
                    issues.add(new ImportIssue("APPROXIMATE_STATUS",
                            "'" + row.statusRaw + "' has no exact match in the pipeline — mapped to "
                                    + mapping.status() + ", please confirm"));
                }
            }
        }

        User matchedAssignedUser = null;
        if (!isBlank(row.assignedRaw)) {
            matchedAssignedUser = ctx.users().stream()
                    .filter(u -> u.getName().equalsIgnoreCase(row.assignedRaw.trim())
                            || u.getName().toLowerCase().startsWith(row.assignedRaw.trim().toLowerCase()))
                    .findFirst().orElse(null);
            if (matchedAssignedUser == null) {
                issues.add(new ImportIssue("UNKNOWN_ASSIGNEE",
                        "Could not match assigned user '" + row.assignedRaw + "' to anyone in the team"));
            }
        }

        ImportRowStatus rowStatus = issues.isEmpty() ? ImportRowStatus.READY : ImportRowStatus.NEEDS_REVIEW;
        return new Result(matchedCompany, dealGroupKey, matchedLender, matchedProduct, mappedStatus,
                matchedAssignedUser, issues, rowStatus);
    }

    private static Lender resolveLender(String raw, Context ctx, List<ImportIssue> issues) {
        String normalized = normalize(raw);

        for (LenderAlias alias : ctx.aliases()) {
            if (normalize(alias.getAlias()).equals(normalized)) {
                return alias.getLender();
            }
        }

        for (Lender lender : ctx.lenders()) {
            if (lender.getName().equalsIgnoreCase(raw.trim())) {
                return lender;
            }
        }

        List<Lender> fuzzyMatches = looseMatches(raw, ctx.lenders());
        if (fuzzyMatches.size() == 1) {
            Lender match = fuzzyMatches.get(0);
            issues.add(new ImportIssue("FUZZY_LENDER",
                    "'" + raw + "' matched existing lender '" + match.getName() + "' by loose match — please confirm"));
            return match;
        }
        if (fuzzyMatches.size() > 1) {
            issues.add(new ImportIssue("AMBIGUOUS_LENDER",
                    "'" + raw + "' loosely matches " + fuzzyMatches.size() + " existing lenders — pick one manually"));
            return null;
        }

        return null;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    public static String normalize(String s) {
        return s == null ? "" : s.trim().toLowerCase().replaceAll("\\s+", " ");
    }

    private static final Set<String> NOISE_WORDS = Set.of("the", "ltd", "limited", "pvt", "private", "co", "company",
            "enhancement");
    private static final Set<String> KIND_WORDS = Set.of("bank", "finance", "financial", "capital", "fincorp",
            "finserv", "credit", "housing", "nbfc");

    private record LenderName(String base, Set<String> kinds) {
    }

    private static LenderName parseLenderName(String name) {
        List<String> words = Arrays.stream((name == null ? "" : name).toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(w -> !w.isEmpty() && !NOISE_WORDS.contains(w))
                .toList();
        Set<String> kinds = words.stream().filter(KIND_WORDS::contains).collect(Collectors.toSet());
        String base = words.stream().filter(w -> !KIND_WORDS.contains(w)).collect(Collectors.joining());
        return new LenderName(base.isEmpty() ? String.join("", words) : base, kinds);
    }

    public static boolean sameLender(String a, String b) {
        LenderName x = parseLenderName(a);
        LenderName y = parseLenderName(b);
        if (x.base().isEmpty() || !x.base().equals(y.base())) {
            return false;
        }
        return x.kinds().isEmpty() || y.kinds().isEmpty() || x.kinds().equals(y.kinds());
    }

    public static List<Lender> looseMatches(String raw, Collection<Lender> lenders) {
        return lenders.stream().filter(l -> sameLender(raw, l.getName())).toList();
    }
}
