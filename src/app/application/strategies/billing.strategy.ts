import { InjectionToken, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE, Transaction } from '@capgo/native-purchases';
import { GOOGLE_PLAY_PACKAGE_NAME } from '@application/config/credits-api.config';
import { BillingPurchase, CreditPackage, PurchaseOutcome } from '@domain/models/billing';

export interface BillingStrategy {
  isStoreAvailable(): Promise<boolean>;
  loadPackages(productIds: readonly string[]): Promise<readonly CreditPackage[]>;
  purchasePackage(productId: string): Promise<PurchaseOutcome>;
  getPendingPurchases(): Promise<readonly BillingPurchase[]>;
  acknowledgePurchase(purchaseToken: string): Promise<void>;
}

function isErrorRecord(value: unknown): value is { readonly code?: unknown; readonly message?: unknown } {
  return typeof value === 'object' && value !== null;
}

function isUserCancelledError(error: unknown): boolean {
  if (!isErrorRecord(error)) return false;
  if (error.code === 'USER_CANCELED') return true;
  if (typeof error.message === 'string') {
    const lower = error.message.toLowerCase();
    return lower.includes('user_canceled') || lower.includes('cancel');
  }
  return false;
}

function toBillingPurchase(transaction: Transaction, packageName: string): BillingPurchase | null {
  if (!transaction.purchaseToken || !transaction.productIdentifier) {
    return null;
  }
  return {
    productId: transaction.productIdentifier,
    purchaseToken: transaction.purchaseToken,
    packageName,
    transactionId: transaction.transactionId,
    isAcknowledged: transaction.isAcknowledged,
  };
}

export class AndroidPlayBillingStrategy implements BillingStrategy {
  constructor(private readonly packageName: string) {}

  async isStoreAvailable(): Promise<boolean> {
    try {
      const result = await NativePurchases.isBillingSupported();
      return result.isBillingSupported;
    } catch {
      return false;
    }
  }

  async loadPackages(productIds: readonly string[]): Promise<readonly CreditPackage[]> {
    if (productIds.length === 0) return [];
    const result = await NativePurchases.getProducts({
      productIdentifiers: [...productIds],
      productType: PURCHASE_TYPE.INAPP,
    });
    return result.products.map((product) => ({
      productId: product.identifier,
      title: product.title,
      description: product.description,
      priceString: product.priceString,
      currencyCode: product.currencyCode,
    }));
  }

  async purchasePackage(productId: string): Promise<PurchaseOutcome> {
    try {
      const transaction = await NativePurchases.purchaseProduct({
        productIdentifier: productId,
        productType: PURCHASE_TYPE.INAPP,
        isConsumable: false,
        autoAcknowledgePurchases: false,
      });
      if (transaction.purchaseState === '0') {
        return { status: 'pending' };
      }
      const purchase = toBillingPurchase(transaction, this.packageName);
      if (!purchase) {
        throw new Error('Missing purchase token in Google Play transaction.');
      }
      return { status: 'purchased', purchase };
    } catch (error: unknown) {
      if (isUserCancelledError(error)) {
        return { status: 'cancelled' };
      }
      throw error;
    }
  }

  async getPendingPurchases(): Promise<readonly BillingPurchase[]> {
    const result = await NativePurchases.getPurchases({
      productType: PURCHASE_TYPE.INAPP,
    });
    const pending: BillingPurchase[] = [];
    for (const transaction of result.purchases) {
      if (transaction.isAcknowledged === true || transaction.purchaseState === '0') {
        continue;
      }
      const purchase = toBillingPurchase(transaction, this.packageName);
      if (purchase) {
        pending.push(purchase);
      }
    }
    return pending;
  }

  async acknowledgePurchase(purchaseToken: string): Promise<void> {
    await NativePurchases.acknowledgePurchase({ purchaseToken });
  }
}

export class StorelessBillingStrategy implements BillingStrategy {
  async isStoreAvailable(): Promise<boolean> {
    return false;
  }

  async loadPackages(): Promise<readonly CreditPackage[]> {
    return [];
  }

  async purchasePackage(): Promise<PurchaseOutcome> {
    return { status: 'unavailable' };
  }

  async getPendingPurchases(): Promise<readonly BillingPurchase[]> {
    return [];
  }

  async acknowledgePurchase(): Promise<void> {
    return;
  }
}

export const BILLING_STRATEGY = new InjectionToken<BillingStrategy>('BILLING_STRATEGY', {
  providedIn: 'root',
  factory: () => {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      return new AndroidPlayBillingStrategy(inject(GOOGLE_PLAY_PACKAGE_NAME));
    }
    return new StorelessBillingStrategy();
  },
});
