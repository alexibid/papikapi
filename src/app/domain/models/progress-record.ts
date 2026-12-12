export const PROGRESS_CSV_HEADER =
  'event_id,timestamp_iso,actor_sub,child_id,event_type,points_delta,payload_json';

export const PROGRESS_EVENT_TYPES = [
  'points_awarded',
  'points_allocated',
  'points_reclaimed',
  'figure_chosen',
  'figure_mounted',
  'figure_removed',
  'credit_set',
  'custom_registered',
  'child_loaded',
] as const;

export type ProgressEventType = (typeof PROGRESS_EVENT_TYPES)[number];

export interface ProgressRecord {
  readonly eventId: string;
  readonly timestampIso: string;
  readonly actorSub: string;
  readonly childId: string;
  readonly eventType: ProgressEventType;
  readonly pointsDelta: number;
  readonly payloadJson: string;
}

export type ProgressSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'corrupted'
  | 'deleted'
  | 'error';

export interface ProgressSyncState {
  readonly status: ProgressSyncStatus;
  readonly pendingCount: number;
  readonly lastSyncedAtIso: string;
  readonly folderId: string;
  readonly figuresFolderId: string;
  readonly fileId: string;
  readonly warningKey: string;
}

export function isProgressEventType(value: string): value is ProgressEventType {
  return (PROGRESS_EVENT_TYPES as readonly string[]).includes(value);
}

export function isProgressRecord(value: unknown): value is ProgressRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['eventId'] === 'string' &&
    candidate['eventId'].length > 0 &&
    typeof candidate['timestampIso'] === 'string' &&
    typeof candidate['actorSub'] === 'string' &&
    typeof candidate['childId'] === 'string' &&
    typeof candidate['eventType'] === 'string' &&
    isProgressEventType(candidate['eventType']) &&
    typeof candidate['pointsDelta'] === 'number' &&
    Number.isFinite(candidate['pointsDelta']) &&
    typeof candidate['payloadJson'] === 'string'
  );
}
