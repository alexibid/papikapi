import { InjectionToken, inject } from '@angular/core';
import { environment } from '@/environments/environment';
import { GoogleAuthService } from '@ibid/services';
import { isStaticAsset, studioFigureUrl } from '@application/config/figures';
import { FigureAssetsService } from '@application/services/figure-assets.service';
import { canonicalFigureId } from '@domain/data/shipped-figures';
import { CatalogueFigure, catalogueFiguresOf } from '@domain/models/catalogue-figure';
import { isKnownCustomFigure } from '@infrastructure/drive/drive-figure-queue';
import { readSyncMarker } from '@infrastructure/drive/drive-sync-marker';
import { PapikapiDriveClient } from '@infrastructure/drive/papikapi-drive.client';

export interface FigureAssetStrategy {
  resolveAssemblyPlanUrl(figureId: string, explicitUrl?: string): Promise<string>;
  modelCandidates(figureId: string, file: string, bundledUrl: string): Promise<readonly string[]>;
  previewUrl(figureId: string, image?: string): string;
  resolvePdfUrl(figureId: string, version: number): Promise<string | null>;
  fetchCatalogue(): Promise<readonly CatalogueFigure[]>;
}

async function resolveDriveCustomAssetUrl(
  deps: {
    readonly assets: FigureAssetsService;
    readonly driveClient?: PapikapiDriveClient | null;
    readonly auth?: GoogleAuthService | null;
  },
  figureId: string,
  file: string
): Promise<string | null> {
  if (!isKnownCustomFigure(figureId)) return null;
  if (typeof deps.assets.cachedAssetUrl === 'function') {
    const cached = await deps.assets.cachedAssetUrl(figureId, file);
    if (cached) return cached;
  }
  if (!deps.driveClient || !deps.auth?.isAuthenticated()) return null;
  try {
    const marker = readSyncMarker();
    const figuresFolderId =
      marker.figuresFolderId || (await deps.driveClient.ensureWorkspace()).figuresFolderId;
    const blob = await deps.driveClient.downloadFigureAsset(figuresFolderId, figureId, file);
    if (!blob) return null;
    if (typeof deps.assets.cacheCustomAsset === 'function') {
      await deps.assets.cacheCustomAsset(figureId, file, blob);
    }
    return typeof deps.assets.cachedAssetUrl === 'function'
      ? await deps.assets.cachedAssetUrl(figureId, file)
      : null;
  } catch {
    return null;
  }
}

function cachedPreviewUrl(assets: FigureAssetsService, figureId: string, image: string): string | null {
  if (!isKnownCustomFigure(figureId)) return null;
  if (typeof assets.cachedObjectUrlSync !== 'function') return null;
  return assets.cachedObjectUrlSync(figureId, image);
}

export class LocalFigureAssetStrategy implements FigureAssetStrategy {
  constructor(
    private readonly assets: FigureAssetsService,
    private readonly driveClient?: PapikapiDriveClient | null,
    private readonly auth?: GoogleAuthService | null
  ) {}

  async resolveAssemblyPlanUrl(figureId: string, explicitUrl?: string): Promise<string> {
    if (isKnownCustomFigure(figureId)) {
      const customUrl = await resolveDriveCustomAssetUrl(
        { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
        figureId,
        'assembly.json'
      );
      if (customUrl) return customUrl;
    }
    if (explicitUrl) {
      return explicitUrl;
    }
    return `${environment.studioBaseUrl}/api/v1/models/${encodeURIComponent(figureId)}/assembly`;
  }

  async modelCandidates(
    figureId: string,
    file: string,
    bundledUrl: string
  ): Promise<readonly string[]> {
    const candidates = [bundledUrl, studioFigureUrl({ figureId, file })];
    if (!isKnownCustomFigure(figureId)) return candidates;
    const customUrl = await resolveDriveCustomAssetUrl(
      { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
      figureId,
      file
    );
    return customUrl ? [customUrl, ...candidates] : candidates;
  }

  previewUrl(figureId: string, image = 'preview-three-quarter.webp'): string {
    return (
      cachedPreviewUrl(this.assets, figureId, image) ??
      `/figures/${canonicalFigureId(figureId)}/${image}`
    );
  }

  async resolvePdfUrl(figureId: string, version: number): Promise<string | null> {
    const studioUrl = `${environment.studioBaseUrl}/models/${figureId}/sheets.pdf?v=${version}`;
    if (await isReachableStaticAsset(studioUrl)) {
      return studioUrl;
    }
    const localUrl = `/figures/${figureId}/sheets.pdf?v=${version}`;
    if (await isReachableStaticAsset(localUrl)) {
      return localUrl;
    }
    try {
      return await this.assets.pdfUrl(figureId);
    } catch {
      return resolveDriveCustomAssetUrl(
        { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
        figureId,
        'sheets.pdf'
      );
    }
  }

  async fetchCatalogue(): Promise<readonly CatalogueFigure[]> {
    if (typeof fetch !== 'function') {
      throw new Error('Fetch API is unavailable to load catalogue.');
    }
    const response = await fetch(`${environment.studioBaseUrl}/api/v1/models`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
      throw new Error('Invalid catalogue response from API.');
    }
    return catalogueFiguresOf(data);
  }
}

export class CdnFigureAssetStrategy implements FigureAssetStrategy {
  constructor(
    private readonly assets: FigureAssetsService,
    private readonly driveClient?: PapikapiDriveClient | null,
    private readonly auth?: GoogleAuthService | null
  ) {}

  async resolveAssemblyPlanUrl(figureId: string): Promise<string> {
    try {
      return await this.assets.assetUrl(figureId, 'assembly.json');
    } catch {
      const customUrl = await resolveDriveCustomAssetUrl(
        { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
        figureId,
        'assembly.json'
      );
      return customUrl ?? this.assets.directUrl(figureId, 'assembly.json');
    }
  }

  async modelCandidates(figureId: string, file: string): Promise<readonly string[]> {
    try {
      return [await this.assets.assetUrl(figureId, file)];
    } catch {
      const customUrl = await resolveDriveCustomAssetUrl(
        { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
        figureId,
        file
      );
      return [customUrl ?? this.assets.directUrl(figureId, file)];
    }
  }

  previewUrl(figureId: string, image = 'preview-three-quarter.webp'): string {
    return (
      cachedPreviewUrl(this.assets, figureId, image) ??
      this.assets.directUrl(canonicalFigureId(figureId), image)
    );
  }

  async resolvePdfUrl(figureId: string): Promise<string | null> {
    try {
      return await this.assets.pdfUrl(figureId);
    } catch {
      const customUrl = await resolveDriveCustomAssetUrl(
        { assets: this.assets, driveClient: this.driveClient, auth: this.auth },
        figureId,
        'sheets.pdf'
      );
      return customUrl ?? this.assets.directUrl(figureId, 'sheets.pdf');
    }
  }

  async fetchCatalogue(): Promise<readonly CatalogueFigure[]> {
    return this.assets.catalogueFigures();
  }
}

export function isLocalEnvironment(): boolean {
  return !environment.production;
}

export const FIGURE_ASSET_STRATEGY = new InjectionToken<FigureAssetStrategy>(
  'FIGURE_ASSET_STRATEGY',
  {
    providedIn: 'root',
    factory: () => {
      const assets = inject(FigureAssetsService);
      const driveClient = inject(PapikapiDriveClient, { optional: true });
      const auth = inject(GoogleAuthService, { optional: true });
      return isLocalEnvironment()
        ? new LocalFigureAssetStrategy(assets, driveClient, auth)
        : new CdnFigureAssetStrategy(assets, driveClient, auth);
    },
  }
);

async function isReachableStaticAsset(url: string): Promise<boolean> {
  try {
    return isStaticAsset(await fetch(url, { method: 'HEAD' }));
  } catch {
    return false;
  }
}
