import {
  LOCKOUT_DURATION_MS,
  LockoutState,
  MAX_PIN_ATTEMPTS,
  PIN_LENGTH,
} from '@domain/models/parent-lock';

const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`);

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin);
}

export function initialLockoutState(): LockoutState {
  return { failedAttempts: 0, lockedUntil: 0 };
}

export function isLockedOut(state: LockoutState, nowMs: number): boolean {
  return state.lockedUntil > nowMs;
}

export function remainingLockoutSeconds(state: LockoutState, nowMs: number): number {
  if (!isLockedOut(state, nowMs)) return 0;
  return Math.ceil((state.lockedUntil - nowMs) / 1000);
}

export function normalizeLockoutState(state: LockoutState, nowMs: number): LockoutState {
  if (state.lockedUntil > 0 && state.lockedUntil <= nowMs) {
    return initialLockoutState();
  }
  return state;
}

export function recordFailedAttempt(state: LockoutState, nowMs: number): LockoutState {
  const normalized = normalizeLockoutState(state, nowMs);
  if (isLockedOut(normalized, nowMs)) {
    return normalized;
  }
  const failedAttempts = normalized.failedAttempts + 1;
  if (failedAttempts >= MAX_PIN_ATTEMPTS) {
    return {
      failedAttempts,
      lockedUntil: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return { failedAttempts, lockedUntil: 0 };
}

function isStringRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const remainder = padded.length % 4;
  const normalized = remainder === 0 ? padded : padded + '='.repeat(4 - remainder);
  return atob(normalized);
}

export function decodeGoogleSubFromIdToken(idToken: string): string {
  const parts = idToken.split('.');
  if (parts.length < 2 || !parts[1]) return '';
  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(parts[1]));
    if (isStringRecord(parsed) && typeof parsed['sub'] === 'string') {
      return parsed['sub'].trim();
    }
    return '';
  } catch {
    return '';
  }
}

export function resolveGoogleIdentity(userEmail: string | null, idToken: string | null): string {
  const normalizedEmail = userEmail ? userEmail.trim().toLowerCase() : '';
  if (normalizedEmail) return normalizedEmail;
  const sub = idToken ? decodeGoogleSubFromIdToken(idToken) : '';
  if (sub) return sub;
  throw new Error('Google account identity is unavailable.');
}

export function matchesGoogleIdentity(
  storedIdentity: string,
  candidateEmail: string | null,
  candidateIdToken: string | null
): boolean {
  const normalizedStored = storedIdentity.trim().toLowerCase();
  if (!normalizedStored) return false;
  const normalizedEmail = candidateEmail ? candidateEmail.trim().toLowerCase() : '';
  if (normalizedEmail && normalizedEmail === normalizedStored) return true;
  const sub = candidateIdToken ? decodeGoogleSubFromIdToken(candidateIdToken).toLowerCase() : '';
  return Boolean(sub && sub === normalizedStored);
}
