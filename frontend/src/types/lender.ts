export interface AgreementStatus { id: string; n: string; s: string; c: string; manual?: boolean }

export const LAGR_ST: AgreementStatus[] = [
  { id: 'pending', n: 'Pending', s: 'Pending', c: '#B0770F', manual: true },
  { id: 'drafted', n: 'Drafted — approved, not sent', s: 'Drafted', c: '#6B7684' },
  { id: 'sent', n: 'Sent to lender', s: 'Sent', c: '#3F6E8C', manual: true },
  { id: 'signed', n: 'Signed', s: 'Signed', c: '#0E8A80', manual: true },
  { id: 'live', n: 'Empanelled — payout pack shared', s: 'Empanelled', c: '#A9741A' },
];

export const ast = (id: string | null | undefined): AgreementStatus =>
  LAGR_ST.find((m) => m.id === (id || 'pending')) || LAGR_ST[0];

export interface Lender {
  id: string;
  name: string;
  spoc: string;
  email: string;
  agrStatus: string;
  agrDate: string | null;
  agrValidityM: number | null;
  payoutPct: number | null;
}

export interface LenderStats {
  lender: string;
  n: number; logged: number; sanc: number; disb: number;
  avgTat: number | null; won: number; lost: number;
}