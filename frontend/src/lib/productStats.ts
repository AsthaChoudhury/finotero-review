import { isSettled } from '../types/pipeline';
import { disbursedOf, type ApiApplication } from './queries';

const DAY = 86400000;

export interface FileStats {
  n: number; live: number; logged: number; sanc: number; disb: number;
  won: number; lost: number; avg: number | null; rate: number | null;
  custCount: number; lendCount: number;
}

export const fileStats = (apps: ApiApplication[], disbByApp: Map<string, number>): FileStats => {
  let n = 0, live = 0, logged = 0, sanc = 0, disb = 0, won = 0, lost = 0;
  const cust = new Set<string>(); const lend = new Set<string>(); const tat: number[] = [];
  apps.forEach((a) => {
    n++;
    if (!isSettled(a.status)) live++;
    logged += Number(a.loggedAmount) || 0;
    sanc += Number(a.sanctionedAmount) || 0;
    disb += disbursedOf(a, disbByApp);
    if (a.status === 'disbursed') won++;
    if (a.status === 'rejected' || a.status === 'custrej') lost++;
    if (a.loginDate && a.outcomeDate) {
      const t = Math.round((new Date(a.outcomeDate).getTime() - new Date(a.loginDate).getTime()) / DAY);
      if (t >= 0) tat.push(t);
    }
    if (a.companyId) cust.add(a.companyId);
    if (a.lenderId) lend.add(a.lenderId);
  });
  return {
    n, live, logged, sanc, disb, won, lost,
    avg: tat.length ? Math.round(tat.reduce((x, y) => x + y, 0) / tat.length) : null,
    rate: won + lost ? Math.round((won / (won + lost)) * 100) : null,
    custCount: cust.size, lendCount: lend.size,
  };
};
