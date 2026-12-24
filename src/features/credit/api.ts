import type { PaymentAccount } from '../accounting/api';
import { http } from '../../lib/api/http';
import type { Sale } from '../sales/api';
import type { Purchase } from '../purchases/api';

export type PaymentStatus = 'PAID' | 'PARTIALLY_PAID' | 'OUTSTANDING';
/** Which debts a list shows; "outstanding" means something is still owed. */
export type DebtFilter = 'outstanding' | 'overdue' | 'partially_paid' | 'paid' | 'all';
export type DebtPaymentMethod = 'CASH' | 'MOBILE_MONEY' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';

export const DEBT_FILTERS: { value: DebtFilter; label: string }[] = [
  { value: 'outstanding', label: 'Outstanding' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'partially_paid', label: 'Part paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'all', label: 'All' },
];

export const DEBT_PAYMENT_METHODS: DebtPaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CARD', 'OTHER'];

export const DEBT_PAYMENT_LABELS: Record<DebtPaymentMethod, string> = {
  CASH: 'Cash',
  MOBILE_MONEY: 'Mobile money',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  OTHER: 'Other',
};

/** One entry of a payment history. A REVERSAL has a negative amount and undoes reversesPaymentId. */
export interface Payment {
  id: string;
  kind: 'PAYMENT' | 'REVERSAL';
  amount: number;
  paidOn: string;
  method: DebtPaymentMethod;
  /** Where the money went in or came out. */
  account?: PaymentAccount;
  note?: string;
  reversesPaymentId?: string;
  reversed: boolean;
  recordedByName: string;
  createdAt: string;
}

export interface PaymentInput {
  amount: string;
  /** YYYY-MM-DD; defaults to today on the server. */
  paidOn?: string;
  method: DebtPaymentMethod;
  /** Left out: the method's usual account. */
  account?: PaymentAccount;
  note?: string;
}

export interface CustomerLookup {
  phone?: string;
  valid: boolean;
  customer?: { id: string; name: string; phone: string; outstandingBalance: number; openSaleCount: number };
}

export async function lookupCustomer(phone: string): Promise<CustomerLookup> {
  const { data } = await http.get<CustomerLookup>('/v1/customers/lookup', { params: { phone } });
  return data;
}

export async function paySale(saleId: string, input: PaymentInput): Promise<Sale> {
  const { data } = await http.post<Sale>(`/v1/sales/${saleId}/payments`, cleanPayment(input));
  return data;
}

export async function reverseSalePayment(saleId: string, paymentId: string, reason: string): Promise<Sale> {
  const { data } = await http.post<Sale>(`/v1/sales/${saleId}/payments/${paymentId}/reverse`, { reason });
  return data;
}

export async function payPurchase(purchaseId: string, input: PaymentInput): Promise<Purchase> {
  const { data } = await http.post<Purchase>(`/v1/purchases/${purchaseId}/payments`, cleanPayment(input));
  return data;
}

export async function reversePurchasePayment(purchaseId: string, paymentId: string, reason: string): Promise<Purchase> {
  const { data } = await http.post<Purchase>(`/v1/purchases/${purchaseId}/payments/${paymentId}/reverse`, { reason });
  return data;
}

function cleanPayment(input: PaymentInput) {
  return {
    amount: input.amount,
    paidOn: input.paidOn || undefined,
    method: input.method,
    note: input.note?.trim() || undefined,
  };
}
