export const PIN_LENGTH = 4;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

export type BiometryKind = 'faceId' | 'touchId' | 'fingerprint' | 'biometric' | 'none';

export type BiometricResult = 'matched' | 'failed' | 'cancelled' | 'unavailable';

export interface BiometricAvailability {
  readonly available: boolean;
  readonly kind: BiometryKind;
}

export interface StoredPinRecord {
  readonly hash: string;
  readonly salt: string;
  readonly googleIdentity: string;
}

export type PinRecordState =
  | { readonly configured: false }
  | { readonly configured: true; readonly record: StoredPinRecord };

export interface LockoutState {
  readonly failedAttempts: number;
  readonly lockedUntil: number;
}

export type GateStep =
  | 'loading'
  | 'setup-google'
  | 'setup-pin'
  | 'setup-pin-confirm'
  | 'unlock'
  | 'reset-pin'
  | 'reset-pin-confirm';

export type GateFeedbackKind =
  | 'wrong-pin'
  | 'pin-mismatch'
  | 'locked-out'
  | 'biometric-failed'
  | 'google-cancelled'
  | 'google-mismatch'
  | 'google-error';

export type PinUnlockOutcome = 'matched' | 'wrong' | 'locked';

export type GoogleSignInOutcome =
  | { readonly status: 'ok'; readonly identity: string }
  | { readonly status: 'cancelled' }
  | { readonly status: 'error'; readonly message: string };

export type GoogleResetOutcome = 'matched' | 'mismatch' | 'cancelled' | 'error';
