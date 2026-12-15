/** Income ledger types shared by backend service and renderer. */

export interface IncomeEntry {
  id: string;
  amount: number;
  currency: string;
  label: string;
  category: string;
  opportunityId: string | null;
  occurredAt: string;
  notes: string;
  createdAt: string;
}

export interface IncomeCategoryTotal {
  category: string;
  total: number;
  count: number;
}

export interface IncomeMonthBucket {
  month: string;
  total: number;
  count: number;
}

export interface IncomeSummary {
  totalAllTime: number;
  totalThisMonth: number;
  entryCount: number;
  byCategory: IncomeCategoryTotal[];
  byMonth: IncomeMonthBucket[];
}
