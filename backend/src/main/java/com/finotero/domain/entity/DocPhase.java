package com.finotero.domain.entity;

import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.EntityType;

import java.util.regex.Pattern;

public final class DocPhase {
    public static final String PRE = "pre";
    public static final String POST = "post";

    private static final Pattern PRE_LOGIN = Pattern.compile(
            "gst certificate|company pan card|gstr-3b|bank statement|audited financials", Pattern.CASE_INSENSITIVE);
    private static final Pattern PROPRIETOR_PAN = Pattern.compile("^self-attested pan card$", Pattern.CASE_INSENSITIVE);

    private DocPhase() {
    }

    public static String defaultFor(ChecklistScope scope, EntityType entityType, String docName) {
        if (scope != ChecklistScope.CUSTOMER || docName == null) {
            return POST;
        }
        boolean pre = PRE_LOGIN.matcher(docName).find()
                || (entityType == EntityType.SOLE_PROPRIETORSHIP && PROPRIETOR_PAN.matcher(docName.trim()).find());
        return pre ? PRE : POST;
    }
}
