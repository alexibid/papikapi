import { Injectable, inject, signal } from '@angular/core';
import { GoogleAuthService } from '@ibid/services';
import { BiometricAuthenticator } from '@application/ports/biometric-authenticator';
import { PinVault } from '@application/ports/pin-vault';
import { NativeBiometricAuthenticator } from '@infrastructure/biometrics/native-biometric.authenticator';
import { HashedPinVault } from '@infrastructure/storage/hashed-pin.vault';
import {
  BiometricResult,
  BiometryKind,
  GoogleResetOutcome,
  GoogleSignInOutcome,
  LockoutState,
  PinUnlockOutcome,
} from '@domain/models/parent-lock';
import {
  initialLockoutState,
  isLockedOut,
  isValidPin,
  matchesGoogleIdentity,
  normalizeLockoutState,
  recordFailedAttempt,
  resolveGoogleIdentity,
} from '@domain/services/pin-lockout';

@Injectable({ providedIn: 'root' })
export class ParentLockService {
  private readonly vault = inject(PinVault, { optional: true }) ?? inject(HashedPinVault);
  private readonly biometrics =
    inject(BiometricAuthenticator, { optional: true }) ?? inject(NativeBiometricAuthenticator);
  private readonly googleAuth = inject(GoogleAuthService);

  public readonly unlocked = signal(false);
  public readonly configured = signal(false);
  public readonly initialized = signal(false);
  public readonly lockout = signal<LockoutState>(initialLockoutState());
  public readonly biometryKind = signal<BiometryKind>('none');
  public readonly biometricsAvailable = signal(false);

  private initPromise: Promise<void> | undefined;

  async ensureInitialized(): Promise<void> {
    if (this.initialized()) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.loadState().finally(() => {
      this.initPromise = undefined;
    });
    return this.initPromise;
  }

  lock(): void {
    this.unlocked.set(false);
  }

  async refreshLockout(nowMs = Date.now()): Promise<LockoutState> {
    const current = this.lockout();
    const normalized = normalizeLockoutState(current, nowMs);
    if (normalized !== current) {
      await this.vault.writeLockout(normalized);
      this.lockout.set(normalized);
    }
    return normalized;
  }

  async authenticateWithGoogle(): Promise<GoogleSignInOutcome> {
    try {
      const session = await this.googleAuth.signIn();
      if (!session) return { status: 'cancelled' };
      const identity = resolveGoogleIdentity(session.userEmail, session.idToken);
      return { status: 'ok', identity };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      return { status: 'error', message };
    }
  }

  async reauthenticateForReset(): Promise<GoogleResetOutcome> {
    const pinState = await this.vault.readPin();
    if (!pinState.configured) {
      throw new Error('Parent PIN is not configured.');
    }
    try {
      const session = await this.googleAuth.reauthenticate();
      if (!session) return 'cancelled';
      const matched = matchesGoogleIdentity(
        pinState.record.googleIdentity,
        session.userEmail,
        session.idToken
      );
      return matched ? 'matched' : 'mismatch';
    } catch {
      return 'error';
    }
  }

  async setupPin(pin: string, googleIdentity: string): Promise<void> {
    if (!isValidPin(pin)) {
      throw new Error('PIN must be exactly 4 digits.');
    }
    if (!googleIdentity.trim()) {
      throw new Error('Google account identity is required.');
    }
    const record = await this.vault.createPinRecord(pin, googleIdentity.trim());
    await this.vault.writePin(record);
    const reset = initialLockoutState();
    await this.vault.writeLockout(reset);
    this.lockout.set(reset);
    this.configured.set(true);
    this.unlocked.set(true);
  }

  async resetPin(pin: string): Promise<void> {
    const pinState = await this.vault.readPin();
    if (!pinState.configured) {
      throw new Error('Parent PIN is not configured.');
    }
    await this.setupPin(pin, pinState.record.googleIdentity);
  }

  async attemptBiometricUnlock(reason: string): Promise<BiometricResult> {
    await this.ensureInitialized();
    const currentLockout = await this.refreshLockout();
    if (isLockedOut(currentLockout, Date.now())) {
      return 'failed';
    }
    const result = await this.biometrics.verify(reason);
    if (result === 'matched') {
      const reset = initialLockoutState();
      await this.vault.writeLockout(reset);
      this.lockout.set(reset);
      this.unlocked.set(true);
    }
    return result;
  }

  async attemptPinUnlock(pin: string): Promise<PinUnlockOutcome> {
    await this.ensureInitialized();
    const nowMs = Date.now();
    const currentLockout = await this.refreshLockout(nowMs);
    if (isLockedOut(currentLockout, nowMs)) {
      return 'locked';
    }
    const pinState = await this.vault.readPin();
    if (!pinState.configured) {
      throw new Error('Parent PIN is not configured.');
    }
    const matched = await this.vault.verifyPin(pin, pinState.record);
    if (matched) {
      const reset = initialLockoutState();
      await this.vault.writeLockout(reset);
      this.lockout.set(reset);
      this.unlocked.set(true);
      return 'matched';
    }
    const nextLockout = recordFailedAttempt(currentLockout, nowMs);
    await this.vault.writeLockout(nextLockout);
    this.lockout.set(nextLockout);
    return isLockedOut(nextLockout, nowMs) ? 'locked' : 'wrong';
  }

  private async loadState(): Promise<void> {
    const [pinState, rawLockout, availability] = await Promise.all([
      this.vault.readPin(),
      this.vault.readLockout(),
      this.biometrics.isAvailable(),
    ]);
    const nowMs = Date.now();
    const normalizedLockout = normalizeLockoutState(rawLockout, nowMs);
    if (normalizedLockout !== rawLockout) {
      await this.vault.writeLockout(normalizedLockout);
    }
    this.configured.set(pinState.configured);
    this.lockout.set(normalizedLockout);
    this.biometricsAvailable.set(availability.available);
    this.biometryKind.set(availability.kind);
    this.initialized.set(true);
  }
}
