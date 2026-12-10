import { InjectionToken, inject, isDevMode } from '@angular/core';
import { isStaticAsset, studioFigureUrl } from '@application/config/figures';
import { FigureAssetsService } from '@application/services/figure-assets.service';
import { canonicalFigureId } from '@domain/data/shipped-figures';
import { CatalogueFigure, catalogueFiguresOf } from '@domain/models/catalogue-figure';

export interface FigureAssetStrategy {
  resolveAssemblyPlanUrl(figureId: string, explicitUrl?: string): Promise<string>;
  modelCandidates(figureId: string, file: string, bundledUrl: string): Promise<readonly string[]>;
  previewUrl(figureId: string, image?: string): string;
  resolvePdfUrl(figureId: string, version: number): Promise<string | null>;
  fetchCatalogue(): Promise<readonly CatalogueFigure[]>;
}

export class LocalFigureAssetStrategy implements FigureAssetStrategy {
  constructor(private readonly assets: FigureAssetsService) {}

  async resolveAssemblyPlanUrl(figureId: string, explicitUrl?: string): Promise<string> {
    if (explicitUrl) {
      return explicitUrl;
    }
    return `http://localhost:4500/api/v1/models/${encodeURIComponent(figureId)}/assembly`;
  }

  async modelCandidates(
    figureId: string,
    file: string,
    bundledUrl: string
  ): Promise<readonly string[]> {
    return [bundledUrl, studioFigureUrl({ figureId, file })];
  }

  previewUrl(figureId: string, image = 'preview-three-quarter.webp'): string {
    return `/figures/${canonicalFigureId(figureId)}/${image}`;
  }

  async resolvePdfUrl(figureId: string, version: number): Promise<string | null> {
    const studioUrl = `http://localhost:4500/models/${figureId}/sheets.pdf?v=${version}`;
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
      return null;
    }
  }

  async fetchCatalogue(): Promise<readonly CatalogueFigure[]> {
    if (typeof fetch !== 'function') {
      return [];
    }
    try {
      const response = await fetch('http://localhost:4500/api/v1/models', {
        cache: 'no-store',
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return catalogueFiguresOf(data);
        }
      }
    } catch {
      return this.safeAssetsCatalogue();
    }
    return this.safeAssetsCatalogue();
  }

  private async safeAssetsCatalogue(): Promise<readonly CatalogueFigure[]> {
    try {
      const figures = await this.assets.catalogueFigures();
      return figures.length > 0 ? figures : [];
    } catch {
      return [];
    }
  }
}

export class CdnFigureAssetStrategy implements FigureAssetStrategy {
  constructor(private readonly assets: FigureAssetsService) {}

  async resolveAssemblyPlanUrl(figureId: string): Promise<string> {
    try {
      return await this.assets.assetUrl(figureId, 'assembly.json');
    } catch {
      return this.assets.directUrl(figureId, 'assembly.json');
    }
  }

  async modelCandidates(figureId: string, file: string): Promise<readonly string[]> {
    try {
      return [await this.assets.assetUrl(figureId, file)];
    } catch {
      return [this.assets.directUrl(figureId, file)];
    }
  }

  previewUrl(figureId: string, image = 'preview-three-quarter.webp'): string {
    return this.assets.directUrl(canonicalFigureId(figureId), image);
  }

  async resolvePdfUrl(figureId: string): Promise<string | null> {
    try {
      return await this.assets.pdfUrl(figureId);
    } catch {
      return this.assets.directUrl(figureId, 'sheets.pdf');
    }
  }

  async fetchCatalogue(): Promise<readonly CatalogueFigure[]> {
    try {
      const figures = await this.assets.catalogueFigures();
      return figures.length > 0 ? figures : [];
    } catch {
      return [];
    }
  }
}

export function isLocalEnvironment(): boolean {
  if (isDevMode()) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  const hostname = window.location?.hostname ?? '';
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export const FIGURE_ASSET_STRATEGY = new InjectionToken<FigureAssetStrategy>(
  'FIGURE_ASSET_STRATEGY',
  {
    providedIn: 'root',
    factory: () => {
      const assets = inject(FigureAssetsService);
      return isLocalEnvironment()
        ? new LocalFigureAssetStrategy(assets)
        : new CdnFigureAssetStrategy(assets);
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
