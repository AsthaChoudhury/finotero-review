import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, unwrap, type ApiEnvelope } from './api';
import { queryKeys } from './queries';
import { showToast } from '../components/shared/Toast';

export interface ApiImportBatch {
  id: string; sourceFilename: string; status: 'PENDING_REVIEW' | 'COMMITTED' | 'DISCARDED';
  totalRows: number; readyRows: number; reviewRows: number; errorRows: number; createdRows: number; skippedRows: number;
  createdAt: string; committedAt: string | null;
}

export interface ApiImportRow {
  id: string; sheetName: string; rowNumber: number;
  companyNameRaw: string | null; matchedCompanyId: string | null; matchedCompanyName: string | null;
  dealGroupKey: string | null; matchedDealId: string | null;
  lenderRaw: string | null; matchedLenderId: string | null; matchedLenderName: string | null;
  productRaw: string | null; matchedProductId: string | null; matchedProductName: string | null;
  statusRaw: string | null; mappedStatus: string | null;
  amountRequested: number | null; loggedAmount: number | null; sanctionedAmount: number | null;
  loginDate: string | null; outcomeDate: string | null; nextAction: string | null; nextActionDate: string | null; remarks: string | null;
  assignedRaw: string | null; matchedAssignedUserId: string | null; matchedAssignedUserName: string | null;
  rowStatus: 'READY' | 'NEEDS_REVIEW' | 'ERROR';
  issues: { code: string; message: string }[] | null;
  resolution: ImportResolution | null;
}

export interface ImportResolution {
  companyId?: string | null; lenderId?: string | null; productId?: string | null;
  assignedUserId?: string | null; mappedStatus?: string | null; skip?: boolean | null;
}

export interface ApiImportCommit {
  batchId: string; companiesCreated: number; dealsCreated: number; applicationsCreated: number;
  lendersCreated: number; productsCreated: number; leadsCreated: number; rowsSkipped: number;
  skipped: { rowId: string; rowNumber: number; sheetName: string; reason: string }[];
}

const keys = {
  batches: ['imports'] as const,
  batch: (id: string) => ['imports', id] as const,
  rows: (id: string) => ['imports', id, 'rows'] as const,
};

export const useImportBatches = () => useQuery({
  queryKey: keys.batches,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<ApiImportBatch[]>>('/api/v1/imports')).data),
});

export const useImportBatch = (id: string) => useQuery({
  queryKey: keys.batch(id), enabled: !!id,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<ApiImportBatch>>(`/api/v1/imports/${id}`)).data),
});

export const useImportRows = (id: string) => useQuery({
  queryKey: keys.rows(id), enabled: !!id,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<ApiImportRow[]>>(`/api/v1/imports/${id}/rows`)).data),
});

const fail = (what: string) => (err: unknown) => showToast(`${what}: ${errorMessage(err)}`, 6000);

// Matches spring.servlet.multipart.max-file-size in the backend's application.yml.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const useUploadWorkbook = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('That file is too large. The limit is 10 MB.');
      const form = new FormData();
      form.append('file', file);
      return unwrap((await api.post<ApiEnvelope<ApiImportBatch>>('/api/v1/imports/preview', form)).data);
    },
    onError: fail('Could not read that workbook'),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.batches, exact: true }),
  });
};

export const useResolveImportRow = (batchId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rowId, resolution }: { rowId: string; resolution: ImportResolution }) =>
      unwrap((await api.patch<ApiEnvelope<ApiImportRow>>(`/api/v1/imports/${batchId}/rows/${rowId}`, resolution)).data),
    onSuccess: (row) => {
      qc.setQueryData<ApiImportRow[]>(keys.rows(batchId), (prev) => prev?.map((r) => (r.id === row.id ? row : r)));
    },
    onError: fail('Could not save that row'),
  });
};

export const useCommitImport = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (batchId: string) =>
      unwrap((await api.post<ApiEnvelope<ApiImportCommit>>(`/api/v1/imports/${batchId}/commit`)).data),
    onError: fail('Import failed'),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.batches });
      [queryKeys.companies, queryKeys.deals, queryKeys.applications, queryKeys.lenders, queryKeys.products]
        .forEach((queryKey) => qc.invalidateQueries({ queryKey }));
    },
  });
};

export const useDiscardImport = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (batchId: string) => { await api.delete(`/api/v1/imports/${batchId}`); },
    onError: fail('Could not discard'),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.batches }),
  });
};
