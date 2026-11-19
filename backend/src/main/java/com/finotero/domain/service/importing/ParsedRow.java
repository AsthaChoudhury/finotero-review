package com.finotero.domain.service.importing;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

public class ParsedRow {
    public String sheetName;
    public int rowNumber;
    public final Map<String, String> rawByHeader = new LinkedHashMap<>();

    public String companyNameRaw;
    public BigDecimal amountRequested;
    public String fiPlanRaw;
    public LocalDate loginDate;
    public String productRaw;
    public String lenderRaw;
    public String statusRaw;
    public LocalDate decisionDate;
    public LocalDate renewalDate;
    public String renewalStatus;
    public BigDecimal loggedAmount;
    public BigDecimal sanctionedAmount;
    public BigDecimal disbursedAmount;
    public String nextAction;
    public LocalDate nextActionDate;
    public String remarks;
    public String remarksLender;
    public String mandateStatusRaw;
    public BigDecimal mandateFeePct;
    public String assignedRaw;
    public String referredByRaw;

    public ParsedRow withLender(String lender) {
        ParsedRow copy = new ParsedRow();
        copy.sheetName = sheetName;
        copy.rowNumber = rowNumber;
        copy.rawByHeader.putAll(rawByHeader);
        copy.companyNameRaw = companyNameRaw;
        copy.amountRequested = amountRequested;
        copy.fiPlanRaw = fiPlanRaw;
        copy.loginDate = loginDate;
        copy.productRaw = productRaw;
        copy.lenderRaw = lender;
        copy.statusRaw = statusRaw;
        copy.decisionDate = decisionDate;
        copy.renewalDate = renewalDate;
        copy.renewalStatus = renewalStatus;
        copy.loggedAmount = loggedAmount;
        copy.sanctionedAmount = sanctionedAmount;
        copy.disbursedAmount = disbursedAmount;
        copy.nextAction = nextAction;
        copy.nextActionDate = nextActionDate;
        copy.remarks = remarks;
        copy.remarksLender = remarksLender;
        copy.mandateStatusRaw = mandateStatusRaw;
        copy.mandateFeePct = mandateFeePct;
        copy.assignedRaw = assignedRaw;
        copy.referredByRaw = referredByRaw;
        return copy;
    }

    public boolean hasOnlyCompanyName() {
        return amountRequested == null && fiPlanRaw == null && loginDate == null && productRaw == null
                && lenderRaw == null && statusRaw == null && decisionDate == null && loggedAmount == null
                && sanctionedAmount == null && disbursedAmount == null && nextAction == null
                && nextActionDate == null && remarks == null && remarksLender == null && mandateStatusRaw == null
                && mandateFeePct == null && assignedRaw == null && referredByRaw == null;
    }
}
