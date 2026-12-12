export interface CreditPackage {
  readonly productId: string;
  readonly title: string;
  readonly description: string;
  readonly priceString: string;
  readonly currencyCode: string;
}

export interface BillingPurchase {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly packageName: string;
  readonly transactionId?: string;
  readonly isAcknowledged?: boolean;
}

export type PurchaseOutcome =
  | { readonly status: 'purchased'; readonly purchase: BillingPurchase }
  | { readonly status: 'cancelled' }
  | { readonly status: 'pending' }
  | { readonly status: 'unavailable' };

export interface CreditBalanceResult {
  readonly balance: number;
}

export interface ConfirmPurchaseResult {
  readonly balance: number;
  readonly creditsAdded: number;
  readonly alreadyProcessed: boolean;
}

export interface ConfirmGooglePlayPurchaseRequest {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly packageName: string;
}

export interface RedeemVoucherRequest {
  readonly code: string;
}

export interface RedeemVoucherResult {
  readonly balance: number;
  readonly creditsAdded: number;
}

export type VoucherRedeemFeedback =
  | { readonly kind: 'success'; readonly creditsAdded: number }
  | { readonly kind: 'error'; readonly messageKey?: string; readonly reason?: string };

const VOUCHER_CODE_PATTERN = /^PAPIKAPI-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function normalizeVoucherCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidVoucherCode(raw: string): boolean {
  return VOUCHER_CODE_PATTERN.test(normalizeVoucherCode(raw));
}

export const DEFAULT_CREDIT_PRODUCT_IDS: readonly string[] = [
  'papikapi_credits_5',
  'papikapi_credits_20',
  'papikapi_credits_50',
];
