import { Injectable, inject } from '@angular/core';
import { environment } from '@/environments/environment';
import { FigureDisplayNames } from '@ibid/utils';
import { CatalogueFigure } from '@domain/models/catalogue-figure';
import { FIGURE_ASSET_STRATEGY } from '@application/strategies/figure-asset.strategy';
import { readKnownFigures } from '@infrastructure/drive/drive-figure-queue';

export type CreationProgressState = 'running' | 'done' | 'failed';

export interface CreationProgress {
  readonly stepId: string;
  readonly message: string;
  readonly stepIndex: number;
  readonly stepCount: number;
  readonly expectedSeconds: number;
  readonly elapsedInStepMs: number;
  readonly state: CreationProgressState;
}

export type CreationProgressListener = (progress: CreationProgress) => void;

@Injectable({ providedIn: 'root' })
export class CreationProgressService {
  private readonly strategy = inject(FIGURE_ASSET_STRATEGY);
  private readonly inFlightGenerations = new Map<string, Promise<boolean>>();
  private readonly inFlightPicks = new Map<string, Promise<boolean>>();
  private lastErrorMessage: string | null = null;

  connect(figureId: string, listener: CreationProgressListener): () => void {
    if (typeof EventSource === 'undefined') {
      return () => {};
    }

    const url = `${environment.creatorBaseUrl}/api/creator/progress?id=${encodeURIComponent(figureId)}`;
    const source = new EventSource(url);

    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data);
        if (data && typeof data === 'object') {
          listener(data as CreationProgress);
        }
      } catch {
        return;
      }
    };

    return () => source.close();
  }

  getLastError(): string | null {
    return this.lastErrorMessage;
  }

  triggerGeneration(payload: {
    readonly id: string;
    readonly displayName: FigureDisplayNames;
    readonly prompt: string;
    readonly images: readonly string[];
  }): Promise<boolean> {
    const existing = this.inFlightGenerations.get(payload.id);
    if (existing) {
      return existing;
    }

    const request = this.postCreatorAction('/api/creator/generate', payload).finally(() => {
      this.inFlightGenerations.delete(payload.id);
    });
    this.inFlightGenerations.set(payload.id, request);
    return request;
  }

  triggerPick(payload: {
    readonly id: string;
    readonly pick: number;
  }): Promise<boolean> {
    const existing = this.inFlightPicks.get(payload.id);
    if (existing) {
      return existing;
    }

    const request = this.postCreatorAction('/api/creator/pick', payload).finally(() => {
      this.inFlightPicks.delete(payload.id);
    });
    this.inFlightPicks.set(payload.id, request);
    return request;
  }

  sheetUrl(figureId: string): string {
    return `${environment.creatorBaseUrl}/api/creator/sheet?id=${encodeURIComponent(figureId)}`;
  }

  async checkInfo(figureId: string): Promise<{
    readonly hasAlternatives: boolean;
    readonly sheetUrl: string;
  } | null> {
    if (typeof fetch !== 'function') {
      return null;
    }

    try {
      const response = await fetch(
        `${environment.creatorBaseUrl}/api/creator/info?id=${encodeURIComponent(figureId)}`
      );
      if (!response.ok) return null;
      return (await response.json()) as {
        hasAlternatives: boolean;
        sheetUrl: string;
      };
    } catch {
      return null;
    }
  }

  async fetchCatalogue(): Promise<readonly CatalogueFigure[]> {
    const base = await this.strategy.fetchCatalogue();
    const known = readKnownFigures();
    if (known.length === 0) return base;
    const seen = new Set(base.map((fig) => fig.id));
    const merged = [...base];
    for (const fig of known) {
      if (!seen.has(fig.id)) {
        seen.add(fig.id);
        merged.push(fig);
      }
    }
    return merged;
  }

  private async postCreatorAction(path: string, payload: unknown): Promise<boolean> {
    this.lastErrorMessage = null;
    if (typeof fetch !== 'function') {
      this.lastErrorMessage = 'Fetch API is unavailable.';
      return false;
    }

    try {
      const response = await fetch(`${environment.creatorBaseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        this.lastErrorMessage = await this.readErrorMessage(response);
      }
      return response.ok;
    } catch (err) {
      this.lastErrorMessage = err instanceof Error ? err.message : String(err);
      return false;
    }
  }

  private async readErrorMessage(response: Response): Promise<string> {
    try {
      const body = (await response.json()) as { error?: string };
      return body?.error ?? `HTTP ${response.status}: ${response.statusText}`;
    } catch {
      return `HTTP ${response.status}: ${response.statusText}`;
    }
  }
}
