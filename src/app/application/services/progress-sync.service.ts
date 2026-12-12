import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Store } from '@ngrx/store';
import { GoogleAuthService } from '@ibid/services';
import {
  ProgressEventType,
  ProgressRecord,
  ProgressSyncState,
} from '@domain/models/progress-record';
import { isProgressSyncError } from '@domain/models/progress-sync-errors';
import { parseProgressCsv, serializeProgressCsv } from '@domain/services/progress-csv';
import { mergeProgressCsv } from '@domain/services/progress-merge';
import {
  DriveSyncMarker,
  readKnownRecords,
  readPendingRecords,
  readSyncMarker,
  writeKnownRecords,
  writePendingRecords,
  writeSyncMarker,
} from '@infrastructure/drive/drive-sync-marker';
import { PapikapiDriveClient } from '@infrastructure/drive/papikapi-drive.client';
import { PointsActions } from '@application/state/points.actions';
import { selectPointsFeature } from '@application/state/points.selectors';
import { GdprConsentService } from '@application/services/gdpr-consent.service';
import { restoreProgressFromRecords } from '@application/use-cases/restore-progress';

const MAX_CONFLICT_RETRIES = 3;

function isNavigatorOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function createUuid(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

@Injectable({ providedIn: 'root' })
export class ProgressSyncService {
  private readonly driveClient = inject(PapikapiDriveClient);
  private readonly auth = inject(GoogleAuthService);
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly gdprConsent = inject(GdprConsentService);

  private readonly state = signal<ProgressSyncState>(this.buildInitialState());
  private activeSync: Promise<void> | undefined;

  readonly syncState = this.state.asReadonly();
  readonly status = computed(() => this.state().status);
  readonly pendingCount = computed(() => this.state().pendingCount);
  readonly warningKey = computed(() => this.state().warningKey);
  readonly lastSyncedAtIso = computed(() => this.state().lastSyncedAtIso);
  readonly hasWarning = computed(
    () => this.state().status === 'corrupted' || this.state().status === 'deleted'
  );

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        untracked(() => void this.syncNow());
      }
    });

    this.registerConnectivityListeners();
  }

  async recordEvent(
    eventType: ProgressEventType,
    pointsDelta: number,
    payload: Readonly<Record<string, unknown>>
  ): Promise<void> {
    const currentPoints = this.store.selectSignal(selectPointsFeature)();
    const record: ProgressRecord = {
      eventId: createUuid(),
      timestampIso: new Date().toISOString(),
      actorSub: this.auth.userEmail() ?? 'local',
      childId: currentPoints.childId,
      eventType,
      pointsDelta,
      payloadJson: JSON.stringify(payload),
    };

    const pending = [...readPendingRecords(), record];
    writePendingRecords(pending);
    const known = mergeProgressCsv(readKnownRecords(), [record]);
    writeKnownRecords(known);

    if (!isNavigatorOnline() || !this.auth.isAuthenticated()) {
      this.patchState({
        status: isNavigatorOnline() ? this.state().status : 'offline',
        pendingCount: pending.length,
      });
      return;
    }

    this.patchState({ pendingCount: pending.length });
    await this.syncNow();
  }

  async syncNow(): Promise<void> {
    if (!this.gdprConsent.hasConsent()) return;
    if (this.activeSync) return this.activeSync;
    this.activeSync = this.executeSync().finally(() => {
      this.activeSync = undefined;
    });
    return this.activeSync;
  }

  async keepLocalAndRepairRemote(): Promise<void> {
    if (!isNavigatorOnline()) {
      this.patchState({ status: 'offline' });
      return;
    }
    if (!this.auth.isAuthenticated()) return;

    this.patchState({ status: 'syncing', warningKey: '' });
    try {
      const marker = readSyncMarker();
      const localAll = mergeProgressCsv(readKnownRecords(), readPendingRecords());
      const workspace = await this.driveClient.ensureWorkspace();
      const newEtag = await this.driveClient.uploadProgressCsv(
        workspace.fileId,
        serializeProgressCsv(localAll),
        ''
      );
      const nowIso = new Date().toISOString();

      writeKnownRecords(localAll);
      writePendingRecords([]);
      this.persistMarker({
        ...marker,
        folderId: workspace.folderId,
        figuresFolderId: workspace.figuresFolderId,
        fileId: workspace.fileId,
        lastEtag: newEtag,
        lastSyncedAtIso: nowIso,
        knownRemoteExists: true,
      });
      this.patchState({
        status: 'synced',
        pendingCount: 0,
        lastSyncedAtIso: nowIso,
        folderId: workspace.folderId,
        figuresFolderId: workspace.figuresFolderId,
        fileId: workspace.fileId,
        warningKey: '',
      });
    } catch (err: unknown) {
      this.handleSyncError(err);
    }
  }

  private buildInitialState(): ProgressSyncState {
    const marker = readSyncMarker();
    const pending = readPendingRecords();
    return {
      status: isNavigatorOnline() ? 'idle' : 'offline',
      pendingCount: pending.length,
      lastSyncedAtIso: marker.lastSyncedAtIso,
      folderId: marker.folderId,
      figuresFolderId: marker.figuresFolderId,
      fileId: marker.fileId,
      warningKey: '',
    };
  }

  private registerConnectivityListeners(): void {
    if (typeof window === 'undefined') return;
    const onOnline = (): void => {
      if (this.auth.isAuthenticated()) {
        void this.syncNow();
      } else {
        this.patchState({ status: 'idle' });
      }
    };
    const onOffline = (): void => {
      this.patchState({ status: 'offline' });
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    });
  }

  private async executeSync(): Promise<void> {
    if (!isNavigatorOnline()) {
      this.patchState({ status: 'offline' });
      return;
    }
    if (!this.auth.isAuthenticated()) return;

    this.patchState({ status: 'syncing' });
    try {
      const marker = readSyncMarker();
      const workspace = await this.driveClient.ensureWorkspace();
      if (marker.knownRemoteExists && workspace.createdFile) {
        this.patchState({
          status: 'deleted',
          folderId: workspace.folderId,
          figuresFolderId: workspace.figuresFolderId,
          fileId: workspace.fileId,
          warningKey: 'driveWarningDeleted',
        });
        return;
      }

      const finalEtag = await this.mergeAndUploadWithRetry(workspace.fileId, 0);
      const nowIso = new Date().toISOString();
      this.persistMarker({
        folderId: workspace.folderId,
        figuresFolderId: workspace.figuresFolderId,
        fileId: workspace.fileId,
        lastEtag: finalEtag,
        lastSyncedAtIso: nowIso,
        knownRemoteExists: true,
      });
      this.patchState({
        status: 'synced',
        pendingCount: 0,
        lastSyncedAtIso: nowIso,
        folderId: workspace.folderId,
        figuresFolderId: workspace.figuresFolderId,
        fileId: workspace.fileId,
        warningKey: '',
      });
    } catch (err: unknown) {
      this.handleSyncError(err);
    }
  }

  private async mergeAndUploadWithRetry(fileId: string, attempt: number): Promise<string> {
    const remote = await this.driveClient.downloadProgressCsv(fileId);
    const remoteRecords = parseProgressCsv(remote.csvText);
    const localPending = readPendingRecords();
    const localKnown = readKnownRecords();
    const localAll = mergeProgressCsv(localKnown, localPending);
    const merged = mergeProgressCsv(localAll, remoteRecords);

    writeKnownRecords(merged);
    if (remoteRecords.length > 0) {
      const currentState = this.store.selectSignal(selectPointsFeature)();
      const restored = restoreProgressFromRecords(currentState, merged, currentState.childId);
      if (restored !== currentState) {
        this.store.dispatch(PointsActions.restoreProgress({ state: restored }));
      }
    }

    const needsUpload = localPending.length > 0 || merged.length > remoteRecords.length;
    if (!needsUpload) {
      writePendingRecords([]);
      return remote.etag;
    }

    try {
      const newEtag = await this.driveClient.uploadProgressCsv(
        fileId,
        serializeProgressCsv(merged),
        remote.etag
      );
      writePendingRecords([]);
      return newEtag;
    } catch (err: unknown) {
      if (isProgressSyncError(err) && err.code === 'conflict_412' && attempt < MAX_CONFLICT_RETRIES) {
        return this.mergeAndUploadWithRetry(fileId, attempt + 1);
      }
      throw err;
    }
  }

  private handleSyncError(err: unknown): void {
    if (isProgressSyncError(err)) {
      if (err.code === 'corrupted_csv') {
        this.patchState({ status: 'corrupted', warningKey: 'driveWarningCorrupted' });
        return;
      }
      if (err.code === 'remote_deleted') {
        this.patchState({ status: 'deleted', warningKey: 'driveWarningDeleted' });
        return;
      }
      if (err.code === 'offline') {
        this.patchState({ status: 'offline' });
        return;
      }
    }
    this.patchState({ status: 'error' });
  }

  private persistMarker(marker: DriveSyncMarker): void {
    writeSyncMarker(marker);
  }

  private patchState(patch: Partial<ProgressSyncState>): void {
    this.state.update((current) => ({ ...current, ...patch }));
  }
}
