import { Injectable, InjectionToken, Signal, effect, inject, signal, untracked } from '@angular/core';
import { Action, Store } from '@ngrx/store';
import { ChildProfilesStore } from '@application/services/child-profiles-store';
import { BehaviourDomainId } from '@domain/models/behaviour-domain';
import { FigureProgress } from '@domain/models/figure-progress';
import { Shelf } from '@domain/models/trophy';
import { figureAllocation } from '@domain/services/figure-cycle';
import { buildFallbackSignals } from './points-facade-fallback';
import { PointsActions } from './points.actions';
import { pointsReducer } from './points.reducer';
import {
  selectActivePieces,
  selectAllocations,
  selectAsFigureProgress,
  selectCatalogue,
  selectChildId,
  selectConsolidatedPoints,
  selectConsolidatingDashOffset,
  selectConsolidatingProgress,
  selectCreditPips,
  selectCurrentFigureId,
  selectFigurePipsFilled,
  selectFigurePipsTotal,
  selectHiddenShelfFigureIds,
  selectIsCurrentMounted,
  selectMountedFigureIds,
  selectRawPoints,
  selectSeenPiecesByFigure,
  selectShelfFigureIds,
  selectShelves,
  selectUnassignedCredits,
} from './points.selectors';
import { PointsState, getInitialPointsState } from './points.state';

export interface ChildPointsFacade {
  readonly childId: Signal<string>;
  readonly rawPoints: Signal<number>;
  readonly consolidatedPoints: Signal<number>;
  readonly consolidatingProgress: Signal<number>;
  readonly unassignedCredits: Signal<number>;
  readonly currentFigureId: Signal<string>;
  readonly mountedFigureIds: Signal<readonly string[]>;
  readonly shelfFigureIds: Signal<readonly string[]>;
  readonly hiddenShelfFigureIds: Signal<readonly string[]>;
  readonly allocations: Signal<Readonly<Record<string, number>>>;
  readonly seenPiecesByFigure: Signal<Readonly<Record<string, number>>>;
  readonly catalogue: Signal<readonly string[]>;
  readonly isCurrentMounted: Signal<boolean>;
  readonly activePieces: Signal<number>;
  readonly figurePipsTotal: Signal<number>;
  readonly figurePipsFilled: Signal<number>;
  readonly consolidatingDashOffset: Signal<string>;
  readonly creditPips: Signal<readonly { id: string; filled: boolean }[]>;
  readonly asFigureProgress: Signal<FigureProgress>;
  readonly shelves: Signal<readonly Shelf[]>;

  allocationFor(figureId: string): number;

  syncRawPoints(rawPoints: number): void;
  setUnassignedCredit(amount: number): void;
  allocatePoint(targetFigureId?: string): void;
  reclaimPoint(sourceFigureId?: string): void;
  allocateCreditToCurrent(): void;
  chooseFigure(figureId: string, seenPieces?: number): void;
  selectFigure(
    figureId: string,
    options?: { readonly allowCustom?: boolean; readonly forceReload?: boolean; readonly keepMounted?: boolean }
  ): void;
  removeFigureFromShelf(figureId: string): void;
  addFigurePoints(figureId: string, count?: number): void;
  removeFigurePoints(figureId: string, count?: number): void;
  mountCurrentFigure(totalPoints?: number): void;
  setStagePieceTotal(figureId: string, total: number): void;
  setOverridePieces(pieces: number): void;
  markFigureSeen(figureId: string, pieces: number): void;
  registerCustomFigures(ids: readonly string[]): void;
  unregisterCustomFigures(ids: readonly string[]): void;
  addPoints(points: number, domain?: BehaviourDomainId): void;
  reset(): void;
}

@Injectable({ providedIn: 'root' })
export class ChildPointsFacadeImpl implements ChildPointsFacade {
  private readonly store = inject(Store, { optional: true });
  private readonly childProfiles = inject(ChildProfilesStore);
  private readonly fallbackState = signal<PointsState>(getInitialPointsState());
  private readonly fallback = buildFallbackSignals(this.fallbackState);

  readonly childId = this.store ? this.store.selectSignal(selectChildId) : this.fallback.childId;
  readonly rawPoints = this.store ? this.store.selectSignal(selectRawPoints) : this.fallback.rawPoints;
  readonly consolidatedPoints = this.store
    ? this.store.selectSignal(selectConsolidatedPoints)
    : this.fallback.consolidatedPoints;
  readonly consolidatingProgress = this.store
    ? this.store.selectSignal(selectConsolidatingProgress)
    : this.fallback.consolidatingProgress;
  readonly unassignedCredits = this.store
    ? this.store.selectSignal(selectUnassignedCredits)
    : this.fallback.unassignedCredits;
  readonly currentFigureId = this.store
    ? this.store.selectSignal(selectCurrentFigureId)
    : this.fallback.currentFigureId;
  readonly mountedFigureIds = this.store
    ? this.store.selectSignal(selectMountedFigureIds)
    : this.fallback.mountedFigureIds;
  readonly shelfFigureIds = this.store
    ? this.store.selectSignal(selectShelfFigureIds)
    : this.fallback.shelfFigureIds;
  readonly hiddenShelfFigureIds = this.store
    ? this.store.selectSignal(selectHiddenShelfFigureIds)
    : this.fallback.hiddenShelfFigureIds;
  readonly allocations = this.store
    ? this.store.selectSignal(selectAllocations)
    : this.fallback.allocations;
  readonly seenPiecesByFigure = this.store
    ? this.store.selectSignal(selectSeenPiecesByFigure)
    : this.fallback.seenPiecesByFigure;
  readonly catalogue = this.store ? this.store.selectSignal(selectCatalogue) : this.fallback.catalogue;
  readonly isCurrentMounted = this.store
    ? this.store.selectSignal(selectIsCurrentMounted)
    : this.fallback.isCurrentMounted;
  readonly activePieces = this.store
    ? this.store.selectSignal(selectActivePieces)
    : this.fallback.activePieces;
  readonly figurePipsTotal = this.store
    ? this.store.selectSignal(selectFigurePipsTotal)
    : this.fallback.figurePipsTotal;
  readonly figurePipsFilled = this.store
    ? this.store.selectSignal(selectFigurePipsFilled)
    : this.fallback.figurePipsFilled;
  readonly consolidatingDashOffset = this.store
    ? this.store.selectSignal(selectConsolidatingDashOffset)
    : this.fallback.consolidatingDashOffset;
  readonly creditPips = this.store
    ? this.store.selectSignal(selectCreditPips)
    : this.fallback.creditPips;
  readonly asFigureProgress = this.store
    ? this.store.selectSignal(selectAsFigureProgress)
    : this.fallback.asFigureProgress;
  readonly shelves = this.store ? this.store.selectSignal(selectShelves) : this.fallback.shelves;

  constructor() {
    effect(() => {
      const childId = this.childProfiles.activeChildId();
      untracked(() => this.loadChild(childId));
    });
  }

  private dispatch(action: Action): void {
    if (this.store) {
      this.store.dispatch(action);
    } else {
      this.fallbackState.update((state) => pointsReducer(state, action));
    }
  }

  private loadChild(childId: string): void {
    if (childId !== this.childId()) this.dispatch(PointsActions.loadChild({ childId }));
  }

  allocationFor(figureId: string): number {
    return figureAllocation(this.asFigureProgress(), figureId);
  }

  syncRawPoints(rawPoints: number): void {
    this.dispatch(PointsActions.syncRawPoints({ rawPoints }));
  }

  setUnassignedCredit(amount: number): void {
    this.dispatch(PointsActions.setUnassignedCredit({ amount }));
  }

  allocatePoint(targetFigureId?: string): void {
    this.dispatch(PointsActions.allocatePoint({ targetFigureId }));
  }

  reclaimPoint(sourceFigureId?: string): void {
    this.dispatch(PointsActions.reclaimPoint({ sourceFigureId }));
  }

  allocateCreditToCurrent(): void {
    this.dispatch(PointsActions.allocateCreditToCurrent());
  }

  chooseFigure(figureId: string, seenPieces?: number): void {
    this.dispatch(PointsActions.chooseFigure({ figureId, seenPieces }));
  }

  selectFigure(
    figureId: string,
    options?: { readonly allowCustom?: boolean; readonly forceReload?: boolean; readonly keepMounted?: boolean }
  ): void {
    this.dispatch(PointsActions.selectFigure({ figureId, options }));
  }

  removeFigureFromShelf(figureId: string): void {
    this.dispatch(PointsActions.removeFigureFromShelf({ figureId }));
  }

  addFigurePoints(figureId: string, count = 1): void {
    this.dispatch(PointsActions.addFigurePoints({ figureId, count }));
  }

  removeFigurePoints(figureId: string, count = 1): void {
    this.dispatch(PointsActions.removeFigurePoints({ figureId, count }));
  }

  mountCurrentFigure(totalPoints?: number): void {
    this.dispatch(PointsActions.mountCurrentFigure({ totalPoints }));
  }

  setStagePieceTotal(figureId: string, total: number): void {
    this.dispatch(PointsActions.setStagePieceTotal({ figureId, total }));
  }

  setOverridePieces(pieces: number): void {
    this.dispatch(PointsActions.setOverridePieces({ pieces }));
  }

  markFigureSeen(figureId: string, pieces: number): void {
    this.dispatch(PointsActions.markFigureSeen({ figureId, pieces }));
  }

  registerCustomFigures(ids: readonly string[]): void {
    this.dispatch(PointsActions.registerCustomFigures({ ids }));
  }

  unregisterCustomFigures(ids: readonly string[]): void {
    this.dispatch(PointsActions.unregisterCustomFigures({ ids }));
  }

  addPoints(points: number, domain: BehaviourDomainId = 'comportamento'): void {
    this.dispatch(PointsActions.addPointsToDiary({ points, domain }));
  }

  reset(): void {
    this.dispatch(PointsActions.reset());
  }
}

export const CHILD_POINTS_FACADE = new InjectionToken<ChildPointsFacade>(
  'CHILD_POINTS_FACADE',
  {
    providedIn: 'root',
    factory: () => inject(ChildPointsFacadeImpl),
  }
);
