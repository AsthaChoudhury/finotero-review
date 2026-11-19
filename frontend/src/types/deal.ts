export interface Deal {
    id: string;
    companyId: string;

    existingLenderId: string | null;
    amountRequested: number | null;
    productId: string | null;
    referrer: string;
    renewalDate: string | null;
    remarks: string;

    driveFolderId: string | null;
    driveFolderUrl: string | null;

    assignedTo: string | null;
    assignedAt: string | null;
    assignedBy: string | null;

    renewalStatus: string | null;
    cadence: string;
    lastStatusAt: string | null;

    mandateStatus: string;
    mandateDate: string | null;
    mandateFeePct: number | null;
    mandateValidityMonths: number | null;
    mandateMinFee: number | null;
    mandateTrigger: string | null;
    mandateExclusive: string | null;
    mandateText: string;
    mandateApprovedAt: string | null;
    mandateSentAt: string | null;
    mandateFwdAt: string | null;

    createdAt: string;
    updatedAt: string;
}

export interface Application {
    id: string;
    dealId: string;

    lenderId: string | null;
    productId: string | null;
    status: string;

    stageAt: string | null;
    loginDate: string | null;
    loggedAmount: number | null;
    sanctionedAmount: number | null;
    outcomeDate: string | null;

    lenderRemarks: string;
    nextAction: string;
    nextActionDate: string | null;
    snoozeUntil: string | null;

    createdAt: string;
    updatedAt: string;
}

export interface Disbursement {
    id: string;
    applicationId: string;
    date: string;
    amount: number;
    reference: string;
}

export interface CompanyDeals {
    companyId: string;
    deals: (Deal & { applications: Application[] })[];
}
