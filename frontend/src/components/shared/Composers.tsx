import type { FC } from 'react';
import { isSettled } from '../../types/pipeline';
import { ComposeModal, type Channel, type ComposeTarget } from './ComposeModal';
import { showToast } from './Toast';
import {
  customerDraft, fileToLender, lenderStatus, type MessageKind,
} from '../../lib/messages';
import {
  docProgress, useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals, useLenders, useProducts,
} from '../../lib/queries';
import { useUpdateCompany, useUpdateLenderContact } from '../../lib/mutations';

const CUSTOMER_KINDS = [
  { id: 'docs' as const, label: 'Documents pending' },
  { id: 'status' as const, label: 'Status update' },
  { id: 'nudge' as const, label: 'Gentle follow-up' },
];

export const CustomerComposer: FC<{
  companyId: string;
  dealId?: string | null;
  kind?: 'docs' | 'status' | 'nudge';
  channel?: Channel;
  queue?: { index: number; total: number; onSkip: () => void };
  onClose: () => void;
  onSent?: () => void;
}> = ({ companyId, dealId, kind = 'nudge', channel = 'whatsapp', queue, onClose, onSent }) => {
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const productsQ = useProducts();
  const checklistQ = useChecklistItems();
  const docsQ = useAllCompanyDocuments();
  const updateCompany = useUpdateCompany();

  const company = companiesQ.data?.find((c) => c.id === companyId);
  if (!company || !dealsQ.data || !appsQ.data || !checklistQ.data || !docsQ.data) return null;

  const deals = dealsQ.data.filter((d) => d.companyId === companyId);
  const deal = (dealId && deals.find((d) => d.id === dealId)) || deals.find((d) => appsQ.data!.some((a) => a.dealId === d.id && !isSettled(a.status))) || deals[0];
  const apps = appsQ.data.filter((a) => (deal ? a.dealId === deal.id : a.companyId === companyId));
  const docs = docProgress(company.entityType, checklistQ.data, docsQ.data.filter((d) => d.companyId === companyId),
    appsQ.data.filter((a) => a.companyId === companyId));
  const ctx = {
    company, deal, apps, docsOwed: [...docs.query, ...docs.pending],
    productName: productsQ.data?.find((p) => p.id === deal?.productId)?.name,
  };

  return (
    <ComposeModal
      key={companyId}
      title="Message the customer" who={company.name}
      channels={['whatsapp', 'email']} initialChannel={channel}
      kinds={CUSTOMER_KINDS} initialKind={kind}
      draft={(k) => customerDraft(k as 'docs' | 'status' | 'nudge', ctx)}
      to={{ whatsapp: company.contactPhone, email: company.contactEmail }}
      context={{ companyId, dealId: deal?.id }}
      onSaveContact={(ch, v) => updateCompany.mutate(
        { company, changes: ch === 'whatsapp' ? { contactPhone: v } : { contactEmail: v } },
        { onSuccess: () => showToast(`${ch === 'whatsapp' ? 'Number' : 'Email'} saved on ${company.name}`) },
      )}
      queue={queue} onClose={onClose} onSent={onSent}
    />
  );
};

export const LenderComposer: FC<{
  dealId: string;
  applicationId?: string;
  kind: Extract<MessageKind, 'file_to_lender' | 'lender_status'>;
  onClose: () => void;
}> = ({ dealId, applicationId, kind, onClose }) => {
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const lendersQ = useLenders();
  const productsQ = useProducts();
  const checklistQ = useChecklistItems();
  const docsQ = useAllCompanyDocuments();
  const updateContact = useUpdateLenderContact();

  const deal = dealsQ.data?.find((d) => d.id === dealId);
  const company = companiesQ.data?.find((c) => c.id === deal?.companyId);
  if (!deal || !company || !appsQ.data || !lendersQ.data || !checklistQ.data || !docsQ.data) return null;

  const apps = appsQ.data.filter((a) => a.dealId === dealId && (applicationId ? a.id === applicationId : !isSettled(a.status)));
  if (!apps.length) {
    return (
      <>
        <div className="overlay" onClick={onClose} />
        <div className="modal" role="dialog" style={{ maxWidth: 420, padding: 18 }}>
          <div style={{ fontSize: 13, marginBottom: 12 }}>No live lender files on this deal yet — add lenders first.</div>
          <button className="btn" onClick={onClose}>OK</button>
        </div>
      </>
    );
  }
  const targets: ComposeTarget[] = apps.map((a) => {
    const l = lendersQ.data!.find((x) => x.id === a.lenderId);
    return { id: a.id, label: a.lenderName || 'Lender', email: l?.email ?? null, applicationId: a.id, lenderId: a.lenderId };
  });
  const docs = docProgress(company.entityType, checklistQ.data, docsQ.data.filter((d) => d.companyId === company.id),
    appsQ.data.filter((a) => a.companyId === company.id));
  const productName = productsQ.data?.find((p) => p.id === deal.productId)?.name;

  return (
    <ComposeModal
      title={kind === 'file_to_lender' ? 'Send file to lender' : 'Status update to lender'} who={company.name}
      channels={['email']} initialKind={kind}
      draft={(k, t) => (k === 'file_to_lender'
        ? fileToLender({ company, deal, productName, docsInHand: docs.inHand })
        : lenderStatus({ company, app: apps.find((a) => a.id === t?.id) ?? apps[0] }))}
      targets={targets}
      context={{ companyId: company.id, dealId }}
      saveContactLabel="save it to the lender"
      onSaveContact={(_ch, v, t) => {
        const l = lendersQ.data!.find((x) => x.id === t?.lenderId);
        if (l) updateContact.mutate({ lender: l, changes: { email: v } }, { onSuccess: () => showToast(`Email saved on ${l.name}`) });
      }}
      onClose={onClose}
    />
  );
};
