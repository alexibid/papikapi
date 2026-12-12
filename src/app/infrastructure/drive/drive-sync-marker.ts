import { ProgressRecord, isProgressRecord } from '@domain/models/progress-record';

const SYNC_MARKER_KEY = 'papikapi.drive.sync-marker';
const PENDING_RECORDS_KEY = 'papikapi.drive.pending-records';
const KNOWN_RECORDS_KEY = 'papikapi.drive.known-records';

export interface DriveSyncMarker {
  readonly folderId: string;
  readonly figuresFolderId: string;
  readonly fileId: string;
  readonly lastEtag: string;
  readonly lastSyncedAtIso: string;
  readonly knownRemoteExists: boolean;
}

const EMPTY_MARKER: DriveSyncMarker = {
  folderId: '',
  figuresFolderId: '',
  fileId: '',
  lastEtag: '',
  lastSyncedAtIso: '',
  knownRemoteExists: false,
};

function isSyncMarker(value: unknown): value is DriveSyncMarker {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['folderId'] === 'string' &&
    typeof candidate['figuresFolderId'] === 'string' &&
    typeof candidate['fileId'] === 'string' &&
    typeof candidate['lastEtag'] === 'string' &&
    typeof candidate['lastSyncedAtIso'] === 'string' &&
    typeof candidate['knownRemoteExists'] === 'boolean'
  );
}

export function readSyncMarker(): DriveSyncMarker {
  if (typeof localStorage === 'undefined') return EMPTY_MARKER;
  try {
    const raw = localStorage.getItem(SYNC_MARKER_KEY);
    if (!raw) return EMPTY_MARKER;
    const parsed: unknown = JSON.parse(raw);
    return isSyncMarker(parsed) ? parsed : EMPTY_MARKER;
  } catch {
    return EMPTY_MARKER;
  }
}

export function writeSyncMarker(marker: DriveSyncMarker): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(SYNC_MARKER_KEY, JSON.stringify(marker));
}

function readRecordArray(key: string): readonly ProgressRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isProgressRecord);
  } catch {
    return [];
  }
}

export function readPendingRecords(): readonly ProgressRecord[] {
  return readRecordArray(PENDING_RECORDS_KEY);
}

export function writePendingRecords(records: readonly ProgressRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(PENDING_RECORDS_KEY, JSON.stringify(records));
}

export function readKnownRecords(): readonly ProgressRecord[] {
  return readRecordArray(KNOWN_RECORDS_KEY);
}

export function writeKnownRecords(records: readonly ProgressRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KNOWN_RECORDS_KEY, JSON.stringify(records));
}
