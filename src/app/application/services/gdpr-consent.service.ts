import { Injectable, computed, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import {
  CURRENT_CONSENT_POLICY_VERSION,
  GdprConsentRecord,
  isGdprConsentRecord,
} from '@domain/models/gdpr-consent';

const CONSENT_STORAGE_KEY = 'papikapi.gdpr_consent';

@Injectable({ providedIn: 'root' })
export class GdprConsentService {
  readonly initialized = signal(false);
  readonly consentRecord = signal<GdprConsentRecord | null>(null);
  readonly promptVisible = signal(false);

  readonly hasConsent = computed(() => {
    const record = this.consentRecord();
    return record?.accepted === true && record?.policyVersion === CURRENT_CONSENT_POLICY_VERSION;
  });

  private initPromise: Promise<void> | undefined;

  async ensureInitialized(): Promise<void> {
    if (this.initialized()) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.loadState().finally(() => {
      this.initPromise = undefined;
    });
    return this.initPromise;
  }

  async acceptConsent(): Promise<void> {
    await this.persistDecision(true);
  }

  async declineConsent(): Promise<void> {
    await this.persistDecision(false);
  }

  openPrompt(): void {
    this.promptVisible.set(true);
  }

  requireConsent(): boolean {
    if (this.hasConsent()) return true;
    this.openPrompt();
    return false;
  }

  private async loadState(): Promise<void> {
    const record = await this.readRecord();
    this.consentRecord.set(record);
    this.initialized.set(true);
    if (!record || !record.accepted || record.policyVersion !== CURRENT_CONSENT_POLICY_VERSION) {
      this.promptVisible.set(true);
    }
  }

  private async persistDecision(accepted: boolean): Promise<void> {
    const record: GdprConsentRecord = {
      accepted,
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
      timestampIso: new Date().toISOString(),
    };
    await this.writeStorage(JSON.stringify(record));
    this.consentRecord.set(record);
    this.initialized.set(true);
    this.promptVisible.set(false);
  }

  private async readRecord(): Promise<GdprConsentRecord | null> {
    const raw = await this.readStorage();
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isGdprConsentRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private async readStorage(): Promise<string> {
    try {
      const { value } = await Preferences.get({ key: CONSENT_STORAGE_KEY });
      if (typeof value === 'string') return value;
    } catch {
      return this.readLocalFallback();
    }
    return this.readLocalFallback();
  }

  private async writeStorage(value: string): Promise<void> {
    try {
      await Preferences.set({ key: CONSENT_STORAGE_KEY, value });
    } catch {
      this.writeLocalFallback(value);
    }
    this.writeLocalFallback(value);
  }

  private readLocalFallback(): string {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(CONSENT_STORAGE_KEY) ?? '';
  }

  private writeLocalFallback(value: string): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CONSENT_STORAGE_KEY, value);
  }
}
