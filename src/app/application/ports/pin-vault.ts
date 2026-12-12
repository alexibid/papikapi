import { LockoutState, PinRecordState, StoredPinRecord } from '@domain/models/parent-lock';

export abstract class PinVault {
  abstract readPin(): Promise<PinRecordState>;
  abstract writePin(record: StoredPinRecord): Promise<void>;
  abstract createPinRecord(pin: string, googleIdentity: string): Promise<StoredPinRecord>;
  abstract verifyPin(pin: string, record: StoredPinRecord): Promise<boolean>;
  abstract readLockout(): Promise<LockoutState>;
  abstract writeLockout(state: LockoutState): Promise<void>;
}
