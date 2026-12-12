import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { GoogleAuthService } from '@ibid/services';
import { CREDIT_PRODUCT_IDS } from '@application/config/credits-api.config';
import { GdprConsentService } from '@application/services/gdpr-consent.service';
import { BILLING_STRATEGY } from '@application/strategies/billing.strategy';
import {
  BillingPurchase,
  CreditPackage,
  VoucherRedeemFeedback,
  isValidVoucherCode,
  normalizeVoucherCode,
} from '@domain/models/billing';
import { CreditsApiClient, VoucherApiError } from '@infrastructure/api/credits-api.client';

@Injectable({ providedIn: 'root' })
export class CreditsService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(GoogleAuthService);
  private readonly billing = inject(BILLING_STRATEGY);
  private readonly api = inject(CreditsApiClient);
  private readonly productIds = inject(CREDIT_PRODUCT_IDS);
  private readonly gdprConsent = inject(GdprConsentService);

  readonly balance = signal<number | null>(null);
  readonly packages = signal<readonly CreditPackage[]>([]);
  readonly storeAvailable = signal(false);
  readonly online = signal(this.readOnlineState());
  readonly loading = signal(false);
  readonly purchasingProductId = signal<string | null>(null);
  readonly statusMessageKey = signal('');
  readonly redeemingVoucher = signal(false);
  readonly voucherFeedback = signal<VoucherRedeemFeedback | null>(null);

  readonly canPurchase = computed(
    () =>
      this.online() &&
      this.storeAvailable() &&
      !this.loading() &&
      this.purchasingProductId() === null
  );

  private pendingRestore: Promise<void> | null = null;

  constructor() {
    this.registerConnectivityListeners();
  }

  async initializeStore(): Promise<void> {
    this.loading.set(true);
    this.statusMessageKey.set('');
    try {
      const available = await this.billing.isStoreAvailable();
      this.storeAvailable.set(available);

      if (this.canCallApi()) {
        await this.refreshBalance();
      }

      if (available && this.online()) {
        const loaded = await this.billing.loadPackages(this.productIds);
        this.packages.set(loaded);
      } else {
        this.packages.set([]);
      }
    } catch {
      this.statusMessageKey.set('creditsLoadError');
    } finally {
      this.loading.set(false);
    }
  }

  async purchase(productId: string): Promise<void> {
    if (!this.gdprConsent.requireConsent()) {
      return;
    }
    if (!this.online() || !this.storeAvailable() || this.purchasingProductId() !== null) {
      return;
    }
    if (!this.hasAuthToken()) {
      this.statusMessageKey.set('creditsAuthRequired');
      return;
    }

    this.purchasingProductId.set(productId);
    this.statusMessageKey.set('');
    try {
      const outcome = await this.billing.purchasePackage(productId);
      if (outcome.status === 'cancelled') {
        this.statusMessageKey.set('creditsPurchaseCancelled');
        return;
      }
      if (outcome.status === 'pending') {
        this.statusMessageKey.set('creditsPurchasePending');
        return;
      }
      if (outcome.status === 'unavailable') {
        this.statusMessageKey.set('creditsStoreUnavailable');
        return;
      }

      await this.confirmAndAcknowledge(outcome.purchase);
      this.statusMessageKey.set('creditsPurchaseSuccess');
    } catch {
      this.statusMessageKey.set('creditsPurchaseError');
    } finally {
      this.purchasingProductId.set(null);
    }
  }

  restorePendingPurchases(): Promise<void> {
    if (this.pendingRestore) {
      return this.pendingRestore;
    }
    this.pendingRestore = this.runRestorePendingPurchases().finally(() => {
      this.pendingRestore = null;
    });
    return this.pendingRestore;
  }

  clearVoucherFeedback(): void {
    this.voucherFeedback.set(null);
  }

  async redeemVoucher(rawCode: string): Promise<boolean> {
    if (!this.gdprConsent.requireConsent() || this.redeemingVoucher()) {
      return false;
    }

    const code = normalizeVoucherCode(rawCode);
    if (!isValidVoucherCode(code)) {
      this.voucherFeedback.set({ kind: 'error', messageKey: 'creditsVoucherInvalidFormat' });
      return false;
    }
    if (!this.online()) {
      this.voucherFeedback.set({ kind: 'error', messageKey: 'creditsOfflineNotice' });
      return false;
    }
    if (!this.hasAuthToken()) {
      this.voucherFeedback.set({ kind: 'error', messageKey: 'creditsAuthRequired' });
      return false;
    }

    this.redeemingVoucher.set(true);
    this.voucherFeedback.set(null);
    try {
      const result = await this.api.redeemVoucher({ code });
      this.balance.set(result.balance);
      this.voucherFeedback.set({ kind: 'success', creditsAdded: result.creditsAdded });
      return true;
    } catch (error: unknown) {
      if (error instanceof VoucherApiError) {
        this.voucherFeedback.set({ kind: 'error', reason: error.serverMessage });
      } else {
        this.voucherFeedback.set({ kind: 'error', messageKey: 'creditsVoucherError' });
      }
      return false;
    } finally {
      this.redeemingVoucher.set(false);
    }
  }

  async refreshBalance(): Promise<void> {
    if (!this.canCallApi()) {
      return;
    }
    try {
      const result = await this.api.getBalance();
      this.balance.set(result.balance);
    } catch {
      this.statusMessageKey.set('creditsLoadError');
    }
  }

  private async runRestorePendingPurchases(): Promise<void> {
    if (!this.canCallApi()) {
      return;
    }
    const available = await this.billing.isStoreAvailable();
    this.storeAvailable.set(available);
    if (!available) {
      return;
    }
    const pending = await this.billing.getPendingPurchases();
    for (const item of pending) {
      await this.confirmAndAcknowledge(item);
    }
  }

  private async confirmAndAcknowledge(purchase: BillingPurchase): Promise<void> {
    const response = await this.api.confirmGooglePlayPurchase({
      productId: purchase.productId,
      purchaseToken: purchase.purchaseToken,
      packageName: purchase.packageName,
    });
    this.balance.set(response.balance);
    await this.billing.acknowledgePurchase(purchase.purchaseToken);
  }

  private canCallApi(): boolean {
    return this.online() && this.hasAuthToken();
  }

  private hasAuthToken(): boolean {
    return this.auth.isAuthenticated() && Boolean(this.auth.idToken());
  }

  private readOnlineState(): boolean {
    const view = this.document.defaultView;
    return view?.navigator?.onLine ?? true;
  }

  private registerConnectivityListeners(): void {
    const view = this.document.defaultView;
    if (!view) return;

    const onOnline = (): void => {
      this.online.set(true);
    };
    const onOffline = (): void => {
      this.online.set(false);
    };

    view.addEventListener('online', onOnline);
    view.addEventListener('offline', onOffline);
    this.destroyRef.onDestroy(() => {
      view.removeEventListener('online', onOnline);
      view.removeEventListener('offline', onOffline);
    });
  }
}
