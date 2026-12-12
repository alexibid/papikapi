import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { PinVault } from '@application/ports/pin-vault';
import { LockoutState, PinRecordState, StoredPinRecord } from '@domain/models/parent-lock';
import { initialLockoutState } from '@domain/services/pin-lockout';

const PIN_STORAGE_KEY = 'papikapi.parent_lock.pin';
const LOCKOUT_STORAGE_KEY = 'papikapi.parent_lock.lockout';
const SALT_BYTES = 16;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStoredPinRecord(value: unknown): value is StoredPinRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value['hash'] === 'string' &&
    value['hash'].length > 0 &&
    typeof value['salt'] === 'string' &&
    value['salt'].length > 0 &&
    typeof value['googleIdentity'] === 'string' &&
    value['googleIdentity'].length > 0
  );
}

function isLockoutState(value: unknown): value is LockoutState {
  if (!isRecord(value)) return false;
  return (
    typeof value['failedAttempts'] === 'number' &&
    Number.isFinite(value['failedAttempts']) &&
    value['failedAttempts'] >= 0 &&
    typeof value['lockedUntil'] === 'number' &&
    Number.isFinite(value['lockedUntil']) &&
    value['lockedUntil'] >= 0
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function digestPin(pin: string, salt: string): Promise<string> {
  const payload = new TextEncoder().encode(`${salt}:${pin}`);
  const buffer = await globalThis.crypto.subtle.digest('SHA-256', payload);
  return toHex(new Uint8Array(buffer));
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

@Injectable({ providedIn: 'root' })
export class HashedPinVault extends PinVault {
  async readPin(): Promise<PinRecordState> {
    const raw = await this.readStorage(PIN_STORAGE_KEY);
    if (!raw) return { configured: false };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isStoredPinRecord(parsed)) {
        return { configured: true, record: parsed };
      }
      return { configured: false };
    } catch {
      return { configured: false };
    }
  }

  async writePin(record: StoredPinRecord): Promise<void> {
    await this.writeStorage(PIN_STORAGE_KEY, JSON.stringify(record));
  }

  async createPinRecord(pin: string, googleIdentity: string): Promise<StoredPinRecord> {
    const salt = generateSalt();
    const hash = await digestPin(pin, salt);
    return {
      hash,
      salt,
      googleIdentity,
    };
  }

  async verifyPin(pin: string, record: StoredPinRecord): Promise<boolean> {
    const candidateHash = await digestPin(pin, record.salt);
    return constantTimeEquals(candidateHash, record.hash);
  }

  async readLockout(): Promise<LockoutState> {
    const raw = await this.readStorage(LOCKOUT_STORAGE_KEY);
    if (!raw) return initialLockoutState();
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isLockoutState(parsed)) return parsed;
      return initialLockoutState();
    } catch {
      return initialLockoutState();
    }
  }

  async writeLockout(state: LockoutState): Promise<void> {
    await this.writeStorage(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  }

  private async readStorage(key: string): Promise<string> {
    try {
      const { value } = await Preferences.get({ key });
      if (typeof value === 'string') return value;
    } catch {
      return this.readLocalFallback(key);
    }
    return this.readLocalFallback(key);
  }

  private async writeStorage(key: string, value: string): Promise<void> {
    try {
      await Preferences.set({ key, value });
    } catch {
      this.writeLocalFallback(key, value);
    }
    this.writeLocalFallback(key, value);
  }

  private readLocalFallback(key: string): string {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(key) ?? '';
  }

  private writeLocalFallback(key: string, value: string): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  }
}
