import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { figureAssemblyUrl, figureModelUrl, figurePdfUrl } from '@application/config/figures';
import { DiaryStore } from '@application/services/diary-store';
import { FigureProgressStore } from '@application/services/figure-progress-store';
import { RhythmStore } from '@application/services/rhythm-store';
import { FIGURE_ASSET_STRATEGY } from '@application/strategies/figure-asset.strategy';
import { BehaviourDomainId } from '@domain/models/behaviour-domain';
import { PLINTH_PIECES } from '@domain/models/rhythm';
import { arrangeShelves } from '@domain/services/figure-cycle';
import { totalPoints } from '@domain/services/growth-engine';
import { piecesBuilt } from '@domain/services/pieces-built';
import {
  computeConsolidatingDashOffset,
  computeCreditPips,
  computeFigurePipsFilled,
  defaultPiecesForFigure,
} from './home-stage.helpers';

const CELEBRATION_MS = 2800;

@Injectable()
export class HomeStageService {
  private readonly store = inject(DiaryStore);
  private readonly rhythm = inject(RhythmStore);
  private readonly progress = inject(FigureProgressStore);
  private readonly figureStrategy = inject(FIGURE_ASSET_STRATEGY);
  private readonly destroyRef = inject(DestroyRef);

  celebration?: number;
  readonly pieceTotal = signal(0);
  readonly currentModelId = computed(() => this.progress.progress().currentId);
  readonly modelVersion = signal(Date.now());
  readonly figureSource = computed(
    () => `${figureAssemblyUrl(this.currentModelId())}?v=${this.modelVersion()}`
  );
  readonly figureModel = computed(
    () => `${figureModelUrl(this.currentModelId())}?v=${this.modelVersion()}`
  );
  readonly currentPdfUrl = computed(
    () => `${figurePdfUrl(this.currentModelId())}?v=${this.modelVersion()}`
  );
  readonly unassignedCredits = computed(() => this.progress.unassignedCredits());
  readonly consolidatingProgress = computed(() => this.progress.consolidatingProgress());
  readonly consolidatingDashOffset = computed(() =>
    computeConsolidatingDashOffset(this.consolidatingProgress())
  );
  readonly creditPips = computed(() => computeCreditPips(this.unassignedCredits()));
  readonly pieceTotalByFigure = signal<Readonly<Record<string, number>>>({});
  readonly builtPieces = signal(this.progress.progress().seenPieces);
  readonly overridePieces = signal<number>(-1);

  readonly isCurrentComplete = computed(() => {
    const curId = this.currentModelId();
    const total = this.pieceTotal() || this.defaultPiecesFor(curId);
    return total > PLINTH_PIECES && this.activePieces() >= total;
  });

  readonly isCurrentMounted = computed(
    () => this.progress.progress().mountedIds.includes(this.currentModelId()) && this.isCurrentComplete()
  );

  readonly activePieces = computed(() => {
    const override = this.overridePieces();
    if (override >= 0) return override;
    const curId = this.currentModelId();
    if (this.progress.progress().mountedIds.includes(curId)) {
      return this.pieceTotal() || this.defaultPiecesFor(curId);
    }
    return this.builtPieces();
  });

  readonly figurePipsTotal = computed(() => {
    const total = this.pieceTotal() || this.defaultPiecesFor(this.currentModelId());
    return Math.max(1, total - PLINTH_PIECES);
  });

  readonly figurePipsFilled = computed(() =>
    computeFigurePipsFilled({
      built: this.activePieces(),
      total: this.pieceTotal() || this.defaultPiecesFor(this.currentModelId()),
      totalFigPieces: this.figurePipsTotal(),
      allocated: this.progress.allocation(this.currentModelId()),
      overridePieces: this.overridePieces(),
    })
  );

  readonly earnedPieces = computed(() => {
    const curId = this.currentModelId();
    if (this.progress.progress().mountedIds.includes(curId)) {
      return this.pieceTotal() || this.defaultPiecesFor(curId);
    }
    return piecesBuilt(this.progress.allocation(curId), this.rhythm.rhythm());
  });

  readonly shelves = computed(() =>
    arrangeShelves(
      this.progress.progress(),
      this.progress.catalogue,
      this.activePieces(),
      this.pieceTotal() || this.defaultPiecesFor(this.currentModelId()),
      this.rhythm.rhythm(),
      this.pieceTotalByFigure()
    )
  );

  constructor() {
    this.destroyRef.onDestroy(() => window.clearTimeout(this.celebration));
    effect(() => {
      const total = this.pieceTotal() || this.defaultPiecesFor(this.currentModelId());
      const earned = Math.min(total, this.earnedPieces());
      this.builtPieces.set(earned);
      untracked(() => this.progress.markSeen(earned));
    });
  }

  defaultPiecesFor(figureId: string): number {
    return defaultPiecesForFigure(figureId, this.pieceTotalByFigure());
  }

  onStageReady(pieceCount: number): void {
    this.pieceTotal.set(pieceCount);
    if (pieceCount > 0) {
      this.pieceTotalByFigure.update((map) => ({ ...map, [this.currentModelId()]: pieceCount }));
    }
  }

  onStageFailed(): void {
    console.warn(`[papikapi] Assembly stage failed to load figure: ${this.currentModelId()}`);
  }

  onStageSettled(pieces: number): void {
    const total = this.pieceTotal() || this.defaultPiecesFor(this.currentModelId());
    const curId = this.currentModelId();
    if (this.progress.progress().mountedIds.includes(curId)) return;
    if (total === 0 || pieces < total || this.celebration !== undefined) return;
    this.celebration = window.setTimeout(() => {
      this.celebration = undefined;
      this.pieceTotal.set(0);
      this.builtPieces.set(PLINTH_PIECES);
      this.progress.mountCurrent(totalPoints(this.store.tree().branches));
    }, CELEBRATION_MS);
  }

  syncAllocatedPieces(figureId = this.currentModelId()): void {
    this.builtPieces.set(piecesBuilt(this.progress.allocation(figureId), this.rhythm.rhythm()));
  }

  onCreditBarClicked(): void {
    if (this.unassignedCredits() <= 0 || this.isCurrentComplete()) return;
    this.progress.allocateCreditToCurrent();
    this.syncAllocatedPieces();
  }

  onAllocatePoint(figureId: string): void {
    this.progress.allocatePoint(figureId);
    this.syncAllocatedPieces();
  }

  onReclaimPoint(figureId: string): void {
    this.progress.reclaimPoint(figureId);
    this.syncAllocatedPieces();
  }

  onFigureChosen(figureId: string): void {
    window.clearTimeout(this.celebration);
    this.celebration = undefined;
    this.overridePieces.set(-1);
    this.pieceTotal.set(0);
    if (this.progress.progress().mountedIds.includes(figureId)) {
      this.progress.select(figureId, { keepMounted: true });
      this.builtPieces.set(this.defaultPiecesFor(figureId));
    } else {
      this.progress.choose(figureId);
      this.syncAllocatedPieces(figureId);
    }
  }

  onModelSelected(figureId: string): void {
    window.clearTimeout(this.celebration);
    this.celebration = undefined;
    this.overridePieces.set(-1);
    this.pieceTotal.set(0);
    const isMounted = this.progress.progress().mountedIds.includes(figureId);
    this.progress.select(figureId, { allowCustom: true, keepMounted: isMounted });
    if (isMounted) this.builtPieces.set(this.defaultPiecesFor(figureId));
    else this.syncAllocatedPieces(figureId);
  }

  async openPdf(event?: MouseEvent): Promise<void> {
    if (event) event.preventDefault();
    const figureId = this.currentModelId();
    const primaryUrl = `${figurePdfUrl(figureId)}?v=${this.modelVersion()}`;
    const resolved = await this.figureStrategy.resolvePdfUrl(figureId, this.modelVersion());
    window.open(resolved ?? primaryUrl, '_blank');
  }

  resetForNewFigure(): void {
    this.pieceTotal.set(0);
    this.modelVersion.set(Date.now());
  }

  async addPoints(
    currentTotal: number,
    points: number,
    domain: BehaviourDomainId = 'comportamento'
  ): Promise<number> {
    const nextTotal = currentTotal + points;
    this.progress.syncTotalPoints(nextTotal);
    const total = this.pieceTotal() || this.defaultPiecesFor(this.currentModelId());
    this.builtPieces.set(Math.min(total, this.earnedPieces()));
    await this.store.addPoints(points, domain);
    return nextTotal;
  }
}
