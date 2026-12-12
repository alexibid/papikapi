import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ButtonComponent, HandDrawnDirective } from 'ibid-ui';
import { I18nService } from '@ibid/services';
import { GdprConsentService } from '@application/services/gdpr-consent.service';
import { ParentLockService } from '@application/services/parent-lock.service';
import {
  GateFeedbackKind,
  GateStep,
  PIN_LENGTH,
} from '@domain/models/parent-lock';
import { remainingLockoutSeconds } from '@domain/services/pin-lockout';
import { PictogramComponent } from '@ui/atoms/pictogram/pictogram';
import {
  resolveBiometricLabelKey,
  resolveFeedbackKey,
  resolveGateSubtitleKey,
  resolveGateTitleKey,
  resolveTargetRoute,
} from './gate.helpers';

const KEYPAD_DIGITS: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const COUNTDOWN_TICK_MS = 1000;

@Component({
  selector: 'papikapi-gate-page',
  standalone: true,
  imports: [ButtonComponent, HandDrawnDirective, PictogramComponent, RouterModule],
  templateUrl: './gate.page.html',
  styleUrl: './gate.page.scss',
})
export class GatePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly parentLock = inject(ParentLockService);
  protected readonly digits = KEYPAD_DIGITS;

  protected readonly step = signal<GateStep>('loading');
  protected readonly pin = signal('');
  protected readonly busy = signal(false);
  protected readonly feedback = signal<GateFeedbackKind | ''>('');
  protected readonly lockoutSeconds = signal(0);

  protected readonly lockedOut = computed(() => this.lockoutSeconds() > 0);
  protected readonly showKeypad = computed(() => {
    const current = this.step();
    return (
      current === 'setup-pin' ||
      current === 'setup-pin-confirm' ||
      current === 'unlock' ||
      current === 'reset-pin' ||
      current === 'reset-pin-confirm'
    );
  });

  protected readonly slots = computed(() =>
    Array.from({ length: PIN_LENGTH }, (_, index) => index < this.pin().length)
  );

  protected readonly titleText = computed(() =>
    this.i18n.translate(resolveGateTitleKey(this.step()))
  );

  protected readonly subtitleText = computed(() => {
    const key = resolveGateSubtitleKey(this.step());
    return key ? this.i18n.translate(key) : '';
  });

  protected readonly biometricLabel = computed(() =>
    this.i18n.translate(resolveBiometricLabelKey(this.parentLock.biometryKind()))
  );

  protected readonly feedbackText = computed(() => {
    if (this.lockedOut()) {
      return this.i18n
        .translate('gateLockedOut')
        .replace('{{seconds}}', String(this.lockoutSeconds()));
    }
    const key = resolveFeedbackKey(this.feedback());
    if (!key) return '';
    return this.i18n.translate(key).replace('{{seconds}}', String(this.lockoutSeconds()));
  });

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly gdprConsent = inject(GdprConsentService);

  private pendingPin = '';
  private pendingGoogleIdentity = '';
  private countdownId: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopCountdown());
  }

  async ngOnInit(): Promise<void> {
    await this.parentLock.ensureInitialized();
    if (this.parentLock.unlocked()) {
      await this.navigateToTarget();
      return;
    }
    if (!this.parentLock.configured()) {
      this.step.set('setup-google');
      return;
    }
    this.step.set('unlock');
    await this.syncLockoutCountdown();
    if (!this.lockedOut() && this.parentLock.biometricsAvailable()) {
      await this.tryBiometricUnlock();
    }
  }

  protected async signInForSetup(): Promise<void> {
    if (this.busy() || !this.gdprConsent.requireConsent()) return;
    this.busy.set(true);
    this.feedback.set('');
    const outcome = await this.parentLock.authenticateWithGoogle();
    this.busy.set(false);
    if (outcome.status === 'ok') {
      this.pendingGoogleIdentity = outcome.identity;
      this.pin.set('');
      this.step.set('setup-pin');
      return;
    }
    this.feedback.set(outcome.status === 'cancelled' ? 'google-cancelled' : 'google-error');
  }

  protected async tryBiometricUnlock(): Promise<void> {
    if (this.busy() || this.lockedOut()) return;
    this.busy.set(true);
    this.feedback.set('');
    const result = await this.parentLock.attemptBiometricUnlock(
      this.i18n.translate('gateBiometricReason')
    );
    this.busy.set(false);
    if (result === 'matched') {
      await this.navigateToTarget();
      return;
    }
    if (result === 'failed') {
      this.feedback.set('biometric-failed');
    }
  }

  protected async startForgotPin(): Promise<void> {
    if (this.busy() || !this.gdprConsent.requireConsent()) return;
    this.busy.set(true);
    this.feedback.set('');
    const outcome = await this.parentLock.reauthenticateForReset();
    this.busy.set(false);
    if (outcome === 'matched') {
      this.pin.set('');
      this.pendingPin = '';
      this.step.set('reset-pin');
      return;
    }
    if (outcome === 'mismatch') {
      this.feedback.set('google-mismatch');
      return;
    }
    this.feedback.set(outcome === 'cancelled' ? 'google-cancelled' : 'google-error');
  }

  protected press(digit: string): void {
    if (this.busy() || (this.step() === 'unlock' && this.lockedOut())) return;
    if (this.pin().length >= PIN_LENGTH) return;
    this.feedback.set('');
    const nextPin = this.pin() + digit;
    this.pin.set(nextPin);
    if (nextPin.length === PIN_LENGTH) {
      void this.handleCompletedPin(nextPin);
    }
  }

  protected erase(): void {
    if (this.busy() || (this.step() === 'unlock' && this.lockedOut())) return;
    this.pin.update((current) => current.slice(0, -1));
  }

  private async handleCompletedPin(enteredPin: string): Promise<void> {
    const currentStep = this.step();
    if (currentStep === 'setup-pin') {
      this.pendingPin = enteredPin;
      this.pin.set('');
      this.step.set('setup-pin-confirm');
      return;
    }
    if (currentStep === 'setup-pin-confirm') {
      await this.confirmPinSetup(enteredPin);
      return;
    }
    if (currentStep === 'reset-pin') {
      this.pendingPin = enteredPin;
      this.pin.set('');
      this.step.set('reset-pin-confirm');
      return;
    }
    if (currentStep === 'reset-pin-confirm') {
      await this.confirmPinReset(enteredPin);
      return;
    }
    if (currentStep === 'unlock') {
      await this.submitPinUnlock(enteredPin);
    }
  }

  private async confirmPinSetup(enteredPin: string): Promise<void> {
    if (enteredPin !== this.pendingPin) {
      this.pin.set('');
      this.pendingPin = '';
      this.feedback.set('pin-mismatch');
      this.step.set('setup-pin');
      return;
    }
    this.busy.set(true);
    await this.parentLock.setupPin(enteredPin, this.pendingGoogleIdentity);
    this.busy.set(false);
    await this.navigateToTarget();
  }

  private async confirmPinReset(enteredPin: string): Promise<void> {
    if (enteredPin !== this.pendingPin) {
      this.pin.set('');
      this.pendingPin = '';
      this.feedback.set('pin-mismatch');
      this.step.set('reset-pin');
      return;
    }
    this.busy.set(true);
    await this.parentLock.resetPin(enteredPin);
    this.busy.set(false);
    await this.navigateToTarget();
  }

  private async submitPinUnlock(enteredPin: string): Promise<void> {
    this.busy.set(true);
    const outcome = await this.parentLock.attemptPinUnlock(enteredPin);
    this.busy.set(false);
    this.pin.set('');
    if (outcome === 'matched') {
      await this.navigateToTarget();
      return;
    }
    if (outcome === 'locked') {
      this.feedback.set('locked-out');
      await this.syncLockoutCountdown();
      return;
    }
    this.feedback.set('wrong-pin');
  }

  private async syncLockoutCountdown(): Promise<void> {
    await this.parentLock.refreshLockout();
    const seconds = remainingLockoutSeconds(this.parentLock.lockout(), Date.now());
    this.lockoutSeconds.set(seconds);
    this.stopCountdown();
    if (seconds <= 0) return;

    this.countdownId = setInterval(() => {
      const remaining = remainingLockoutSeconds(this.parentLock.lockout(), Date.now());
      this.lockoutSeconds.set(remaining);
      if (remaining <= 0) {
        this.stopCountdown();
        void this.parentLock.refreshLockout();
        if (this.feedback() === 'locked-out') {
          this.feedback.set('');
        }
      }
    }, COUNTDOWN_TICK_MS);
  }

  private stopCountdown(): void {
    if (this.countdownId !== undefined) {
      clearInterval(this.countdownId);
      this.countdownId = undefined;
    }
  }

  private async navigateToTarget(): Promise<void> {
    const requested = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    await this.router.navigateByUrl(resolveTargetRoute(requested));
  }
}
