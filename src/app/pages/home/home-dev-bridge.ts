import { WritableSignal } from '@angular/core';
import { parseArgs } from '@application/services/dev-bridge';
import { DiaryStore } from '@application/services/diary-store';
import { FigureProgressStore } from '@application/services/figure-progress-store';
import { RhythmStore } from '@application/services/rhythm-store';
import { BehaviourDomainId } from '@domain/models/behaviour-domain';
import { piecesBuilt } from '@domain/services/pieces-built';

export interface HomeDevBridgeContext {
  readonly currentModelId: () => string;
  readonly addPoints: (points: number, domain?: BehaviourDomainId) => Promise<void>;
  readonly progress: FigureProgressStore;
  readonly rhythm: RhythmStore;
  readonly store: DiaryStore;
  readonly builtPieces: WritableSignal<number>;
  readonly overridePieces: WritableSignal<number>;
  readonly home: unknown;
}

const BEHAVIOUR_DOMAINS: readonly string[] = [
  'comportamento',
  'rotina',
  'autonomia',
  'social',
  'emocional',
];

export function registerHomeDevBridge(ctx: HomeDevBridgeContext): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const syncBuiltPieces = (): void => {
    const allocated = ctx.progress.allocation(ctx.currentModelId());
    ctx.builtPieces.set(piecesBuilt(allocated, ctx.rhythm.rhythm()));
  };

  (window as unknown as { papikapi?: unknown }).papikapi = {
    addPoints: (amountOrFigureId?: number | string, domainOrFigureId?: BehaviourDomainId | string) => {
      if (
        typeof amountOrFigureId === 'number' &&
        typeof domainOrFigureId === 'string' &&
        BEHAVIOUR_DOMAINS.includes(domainOrFigureId)
      ) {
        void ctx.addPoints(amountOrFigureId, domainOrFigureId as BehaviourDomainId);
        return;
      }
      const { targetId, count } = parseArgs(
        amountOrFigureId,
        domainOrFigureId,
        ctx.currentModelId()
      );
      if (
        amountOrFigureId === undefined &&
        domainOrFigureId === undefined &&
        ctx.progress.unassignedCredits() > 0
      ) {
        ctx.progress.allocatePoint(targetId);
      } else {
        const unassigned = ctx.progress.unassignedCredits();
        if (unassigned > 0) {
          const fromCredit = Math.min(unassigned, count);
          for (let i = 0; i < fromCredit; i++) {
            ctx.progress.allocatePoint(targetId);
          }
          const remainder = count - fromCredit;
          if (remainder > 0) {
            ctx.progress.addFigurePoints(targetId, remainder);
          }
        } else {
          ctx.progress.addFigurePoints(targetId, count);
        }
      }
      syncBuiltPieces();
    },
    removePoints: (amountOrFigureId?: number | string, figureId?: string) => {
      const { targetId, count } = parseArgs(amountOrFigureId, figureId, ctx.currentModelId());
      if (amountOrFigureId === undefined && figureId === undefined) {
        ctx.progress.reclaimPoint(targetId);
      } else {
        ctx.progress.removeFigurePoints(targetId, count);
      }
      syncBuiltPieces();
    },
    allocatePoint: (figureId?: string) =>
      ctx.progress.allocatePoint(figureId ?? ctx.currentModelId()),
    reclaimPoint: (figureId?: string) =>
      ctx.progress.reclaimPoint(figureId ?? ctx.currentModelId()),
    removeFigure: (figureId: string) => ctx.progress.removeFigureFromShelf(figureId),
    removeFigureFromShelf: (figureId: string) => ctx.progress.removeFigureFromShelf(figureId),
    setPieces: (pieces: number) => {
      ctx.overridePieces.set(pieces);
      ctx.builtPieces.set(pieces);
    },
    addCredit: (amount = 1) =>
      ctx.progress.setUnassignedCredit(ctx.progress.unassignedCredits() + amount),
    reset: () => ctx.store.reset(),
    store: ctx.store,
    progress: ctx.progress,
    home: ctx.home,
  };

  return () => {
    delete (window as unknown as { papikapi?: unknown }).papikapi;
  };
}
