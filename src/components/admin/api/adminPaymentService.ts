import { apiClient } from "./apiClient";

export interface PaymentTxnDto {
  txnId: string;
  payer: string;
  country: string;
  role: string;
  amount: number;
  status: string;
  invoiceUrl: string | null;
  ts: string | null;
  /** "USD", "INR", "SAR": the amount is in this. Missing on older servers = USD. */
  currency?: string | null;
  /** "RAZORPAY" or "STRIPE". */
  service?: string | null;
  /** Made in test mode, or not confirmed as real money yet: listed, never counted. */
  test?: boolean;
  /** What went back to them, in the same currency. */
  refunded?: number;
  /** Who a payment from abroad was billed to, as they gave it. Null for India's own, and from older servers. */
  billTo?: { kind?: string | null; name: string; address: string; city: string; state?: string | null; postalCode?: string | null; country: string; taxId?: string | null } | null;
  /** Something a person has to do about it, in a sentence; null when nothing. */
  todo?: string | null;
}

/** Real money one service has taken, in its own currency, in paise or cents. Never added together. */
export interface MoneyTaken {
  service: "RAZORPAY" | "STRIPE" | string;
  currency: string;
  /** What was kept: paid, less what went back. */
  amountMinor: number;
  refundedMinor: number;
  payments: number;
}

export interface PaymentsLedgerResponse {
  /** Real payments only. */
  transactionCount: number;
  /** In US dollars, everything converted. Only for a server that doesn't send `taken`. */
  totalRevenue: number;
  transactions: PaymentTxnDto[];
  /** Razorpay in rupees and Stripe in dollars, always both, 0 or not. */
  taken?: MoneyTaken[];
  /** Payments made in test mode: in the list, not in the numbers. */
  testCount?: number;
}

export const adminPaymentApi = {
  getLedger: async (): Promise<PaymentsLedgerResponse> => {
    const res = await apiClient("/api/admin/payments", { method: "GET" });
    if (!res.ok) throw new Error("Failed to load payment ledger.");
    return res.json();
  }
};