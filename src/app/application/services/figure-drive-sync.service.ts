import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { environment } from '@/environments/environment';
import { FigureDisplayNames } from '@ibid/utils';
import { GoogleAuthService } from '@ibid/services';
import { isStaticAsset, studioFigureUrl } from '@application/config/figures';
import { FigureAssetsService } from '@application/services/figure-assets.service';
import { FigureProgressStore } from '@application/services/figure-progress-store';
import { CatalogueFigure, unnamedFigure } from '@domain/models/catalogue-figure';
import {
  enqueuePendingFigure,
  readKnownFigures,
  readPendingFigures,
  removeKnownFigures,
  removePendingFigure,
  upsertKnownFigures,
} from '@infrastructure/drive/drive-figure-queue';
import {
  DriveFigureAssetFile,
  DriveFigureBundle,
  PapikapiDriveClient,
} from '@infrastructure/drive/papikapi-drive.client';

interface AssetDescriptor {
  readonly fileName: string;
  readonly mimeType: string;
}

const FIGURE_ASSET_FILES: readonly AssetDescriptor[] = [
  { fileName: 'assembly.json', mimeType: 'application/json' },
  { fileName: 'model.glb', mimeType: 'model/gltf-binary' },
  { fileName: 'sheets.pdf', mimeType: 'application/pdf' },
  { fileName: 'preview-three-quarter.webp', mimeType: 'image/webp' },
  { fileName: 'art.jpeg', mimeType: 'image/jpeg' },
];

function isNavigatorOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function localAssetUrl(figureId: string, fileName: string): string {
  if (fileName === 'assembly.json') {
    return `${environment.studioBaseUrl}/api/v1/models/${encodeURIComponent(figureId)}/assembly`;
  }
  return studioFigureUrl({ figureId, file: fileName });
}

@Injectable({ providedIn: 'root' })
export class FigureDriveSyncService {
  private readonly driveClient = inject(PapikapiDriveClient);
  private readonly auth = inject(GoogleAuthService);
  private readonly assets = inject(FigureAssetsService);
  private readonly progressStore = inject(FigureProgressStore);
  private readonly destroyRef = inject(DestroyRef);

  private activeSync: Promise<void> | undefined;

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        untracked(() => void this.syncFigures());
      }
    });

    this.registerConnectivityListener();
  }

  async queueAndSyncFigure(figureId: string, displayName?: FigureDisplayNames): Promise<void> {
    const cleanId = figureId.trim().toLowerCase();
    if (!cleanId) return;

    await this.cacheLocalAssets(cleanId);

    const meta: CatalogueFigure = displayName
      ? { id: cleanId, displayName }
      : unnamedFigure(cleanId);
    upsertKnownFigures([meta]);
    enqueuePendingFigure({
      figureId: cleanId,
      displayName,
      queuedAtIso: new Date().toISOString(),
    });
    this.progressStore.registerCustomFigure(cleanId);

    if (isNavigatorOnline() && this.auth.isAuthenticated()) {
      await this.syncFigures();
    }
  }

  async syncFigures(): Promise<void> {
    if (this.activeSync) return this.activeSync;
    this.activeSync = this.executeSync().finally(() => {
      this.activeSync = undefined;
    });
    return this.activeSync;
  }

  private registerConnectivityListener(): void {
    if (typeof window === 'undefined') return;
    const onOnline = (): void => {
      if (this.auth.isAuthenticated()) {
        void this.syncFigures();
      }
    };
    window.addEventListener('online', onOnline);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', onOnline);
    });
  }

  private async executeSync(): Promise<void> {
    if (!isNavigatorOnline() || !this.auth.isAuthenticated()) return;

    try {
      const workspace = await this.driveClient.ensureWorkspace();
      const figuresFolderId = workspace.figuresFolderId;

      await this.uploadPendingFigures(figuresFolderId);
      await this.reconcileRemoteFigures(figuresFolderId);
    } catch {
      return;
    }
  }

  private async uploadPendingFigures(figuresFolderId: string): Promise<void> {
    const pending = readPendingFigures();
    const knownById = new Map(readKnownFigures().map((fig) => [fig.id, fig]));

    for (const item of pending) {
      const exists = await this.driveClient.hasFigure(figuresFolderId, item.figureId);
      if (!exists) {
        const meta =
          knownById.get(item.figureId) ??
          (item.displayName ? { id: item.figureId, displayName: item.displayName } : unnamedFigure(item.figureId));
        const bundle = await this.buildBundle(item.figureId, meta);
        await this.driveClient.uploadFigure(figuresFolderId, bundle);
      }
      removePendingFigure(item.figureId);
    }
  }

  private async reconcileRemoteFigures(figuresFolderId: string): Promise<void> {
    const remoteIds = await this.driveClient.listFigureIds(figuresFolderId);
    const remoteSet = new Set(remoteIds);
    const pendingSet = new Set(readPendingFigures().map((item) => item.figureId));
    const known = readKnownFigures();
    const knownSet = new Set(known.map((fig) => fig.id));

    const deletedIds = known
      .map((fig) => fig.id)
      .filter((id) => !remoteSet.has(id) && !pendingSet.has(id));

    if (deletedIds.length > 0) {
      removeKnownFigures(deletedIds);
      this.progressStore.unregisterCustomFigures(deletedIds);
      for (const id of deletedIds) {
        await this.assets.evictFigure(id);
      }
    }

    const newRemoteIds = remoteIds.filter((id) => !knownSet.has(id));
    if (newRemoteIds.length === 0) return;

    const discovered: CatalogueFigure[] = [];
    for (const id of newRemoteIds) {
      const meta = (await this.driveClient.downloadFigureMeta(figuresFolderId, id)) ?? unnamedFigure(id);
      discovered.push(meta);
      const preview = await this.driveClient.downloadFigureAsset(
        figuresFolderId,
        id,
        'preview-three-quarter.webp'
      );
      if (preview) {
        await this.assets.cacheCustomAsset(id, 'preview-three-quarter.webp', preview);
      }
    }
    upsertKnownFigures(discovered);
    this.progressStore.registerCustomFigures(newRemoteIds);
  }

  private async cacheLocalAssets(figureId: string): Promise<void> {
    if (typeof fetch !== 'function') return;
    for (const descriptor of FIGURE_ASSET_FILES) {
      try {
        const response = await fetch(localAssetUrl(figureId, descriptor.fileName), {
          cache: 'no-store',
        });
        if (!isStaticAsset(response)) continue;
        const blob = await response.blob();
        await this.assets.cacheCustomAsset(figureId, descriptor.fileName, blob);
      } catch {
        continue;
      }
    }
  }

  private async buildBundle(figureId: string, meta: CatalogueFigure): Promise<DriveFigureBundle> {
    const files: DriveFigureAssetFile[] = [];
    for (const descriptor of FIGURE_ASSET_FILES) {
      const blob = await this.resolveLocalBlob(figureId, descriptor.fileName);
      if (blob) {
        files.push({
          fileName: descriptor.fileName,
          mimeType: descriptor.mimeType,
          blob,
        });
      }
    }
    return { figureId, meta, files };
  }

  private async resolveLocalBlob(figureId: string, fileName: string): Promise<Blob | null> {
    const cached = await this.assets.cachedAssetBlob(figureId, fileName);
    if (cached) return cached;
    if (typeof fetch !== 'function') return null;
    try {
      const response = await fetch(localAssetUrl(figureId, fileName), { cache: 'no-store' });
      if (!isStaticAsset(response)) return null;
      const blob = await response.blob();
      await this.assets.cacheCustomAsset(figureId, fileName, blob);
      return blob;
    } catch {
      return null;
    }
  }
}
