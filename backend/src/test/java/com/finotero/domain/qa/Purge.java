package com.finotero.domain.qa;

import org.springframework.jdbc.core.JdbcTemplate;

import java.util.UUID;

final class Purge {

    private Purge() {
    }

    private static final String APPS = "SELECT id FROM applications WHERE organization_id = ?";
    private static final String DEALS = "SELECT id FROM deals WHERE organization_id = ?";
    private static final String LEADS = "SELECT id FROM leads WHERE organization_id = ?";
    private static final String USERS = "SELECT id FROM users WHERE organization_id = ?";

    static void organisation(JdbcTemplate jdbc, UUID orgId) {
        String[] statements = {
                "DELETE FROM application_stage_history WHERE application_id IN (" + APPS + ")",
                "DELETE FROM disbursements WHERE organization_id = ?",
                "DELETE FROM communications WHERE organization_id = ?",
                "DELETE FROM tasks WHERE organization_id = ?",
                "DELETE FROM meetings WHERE organization_id = ?",
                "DELETE FROM credit_analyses WHERE organization_id = ?",
                "DELETE FROM import_rows WHERE batch_id IN (SELECT id FROM import_batches WHERE organization_id = ?)",
                "DELETE FROM import_batches WHERE organization_id = ?",
                "DELETE FROM lead_change_requests WHERE lead_id IN (" + LEADS + ")",
                "DELETE FROM lead_assignment_history WHERE lead_id IN (" + LEADS + ")",
                "DELETE FROM leads WHERE organization_id = ?",
                "DELETE FROM applications WHERE organization_id = ?",
                "DELETE FROM deal_assignment_history WHERE deal_id IN (" + DEALS + ")",
                "DELETE FROM deal_drive_folders WHERE deal_id IN (" + DEALS + ")",
                "DELETE FROM deals WHERE organization_id = ?",
                "DELETE FROM company_documents WHERE company_id IN (SELECT id FROM companies WHERE organization_id = ?)",
                "DELETE FROM companies WHERE organization_id = ?",
                "DELETE FROM lender_documents WHERE lender_id IN (SELECT id FROM lenders WHERE organization_id = ?)",
                "DELETE FROM lender_aliases WHERE organization_id = ?",
                "DELETE FROM lenders WHERE organization_id = ?",
                "DELETE FROM doc_checklist_items WHERE organization_id = ?",
                "DELETE FROM products WHERE organization_id = ?",
                "DELETE FROM workspace_settings WHERE organization_id = ?",
                "DELETE FROM audit_logs WHERE organization_id = ?",
                "DELETE FROM user_integrations WHERE organization_id = ?",
                "DELETE FROM user_sessions WHERE user_id IN (" + USERS + ")",
                "DELETE FROM users WHERE organization_id = ?",
                "DELETE FROM organizations WHERE id = ?",
        };
        for (String sql : statements) {
            jdbc.update(sql, orgId);
        }
    }
}
