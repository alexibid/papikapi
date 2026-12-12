export type ProgressSyncErrorCode =
  | 'corrupted_csv'
  | 'remote_deleted'
  | 'conflict_412'
  | 'unauthenticated'
  | 'offline'
  | 'drive_api_error';

export class ProgressSyncError extends Error {
  readonly code: ProgressSyncErrorCode;

  constructor(code: ProgressSyncErrorCode, message: string) {
    super(message);
    this.name = 'ProgressSyncError';
    this.code = code;
  }
}

export function isProgressSyncError(value: unknown): value is ProgressSyncError {
  return value instanceof ProgressSyncError;
}
