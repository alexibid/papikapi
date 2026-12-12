import { Signal, computed } from '@angular/core';
import {
  DEFAULT_FIGURE_PIECES,
  SHIPPED_FIGURE_IDS,
  SHIPPED_FIGURE_PIECE_COUNTS,
} from '@domain/data/shipped-figures';
import { FigureProgress } from '@domain/models/figure-progress';
import { DEFAULT_RHYTHM, PLINTH_PIECES } from '@domain/models/rhythm';
import { arrangeShelves } from '@domain/services/figure-cycle';
import { piecesBuilt } from '@domain/services/pieces-built';
import { PointsState } from './points.state';

export function buildFallbackSignals(state: Signal<PointsState>) {
  const catalogue = computed(() =>
    Array.from(new Set([...SHIPPED_FIGURE_IDS, ...state().customFigures]))
  );

  const activePieces = computed(() => {
    const s = state();
    if (s.overridePieces >= 0) return s.overridePieces;
    const curId = s.currentFigureId;
    if (s.mountedFigureIds.includes(curId)) {
      return (
        s.pieceTotalByFigure[curId] ??
        SHIPPED_FIGURE_PIECE_COUNTS[curId] ??
        DEFAULT_FIGURE_PIECES
      );
    }
    return piecesBuilt(s.allocations[curId] ?? 0, DEFAULT_RHYTHM);
  });

  const figurePipsTotal = computed(() => {
    const s = state();
    const curId = s.currentFigureId;
    const total =
      s.pieceTotalByFigure[curId] ??
      SHIPPED_FIGURE_PIECE_COUNTS[curId] ??
      DEFAULT_FIGURE_PIECES;
    return Math.max(1, total - PLINTH_PIECES);
  });

  const figurePipsFilled = computed(() => {
    const s = state();
    const curId = s.currentFigureId;
    if (s.mountedFigureIds.includes(curId)) return 4;
    const allocated = s.allocations[curId] ?? 0;
    if (s.overridePieces < 0 && allocated <= 0) return 0;
    const built = activePieces();
    const builtFigPieces = Math.max(0, built - PLINTH_PIECES);
    const total =
      s.pieceTotalByFigure[curId] ??
      SHIPPED_FIGURE_PIECE_COUNTS[curId] ??
      DEFAULT_FIGURE_PIECES;
    if (built >= total || builtFigPieces >= figurePipsTotal()) return 4;
    const ratio = Math.min(1, Math.max(0, builtFigPieces / figurePipsTotal()));
    return Math.round(ratio * 4 * 100) / 100;
  });

  const consolidatingDashOffset = computed(() => {
    const circumference = 56.548;
    const ratio = Math.max(0, Math.min(1, state().consolidatingProgress / 10));
    return `${circumference * (1 - ratio)}px`;
  });

  const creditPips = computed(() =>
    Array.from({ length: state().unassignedCredits }, (_, index) => ({
      id: `credit-pip-${index}`,
      filled: true,
    }))
  );

  const asFigureProgress = computed((): FigureProgress => {
    const s = state();
    const curId = s.currentFigureId;
    return {
      currentId: curId,
      mountedIds: s.mountedFigureIds,
      baselinePoints: s.rawPoints,
      seenPieces: s.seenPiecesByFigure[curId] ?? PLINTH_PIECES,
      seenPiecesByFigure: s.seenPiecesByFigure,
      unassignedCredit: s.unassignedCredits,
      consolidatingProgress: s.consolidatingProgress,
      allocations: s.allocations,
      shelfIds: s.shelfFigureIds,
      hiddenShelfIds: s.hiddenShelfFigureIds,
    };
  });

  const shelves = computed(() => {
    const s = state();
    const curId = s.currentFigureId;
    const curTotal =
      s.pieceTotalByFigure[curId] ??
      SHIPPED_FIGURE_PIECE_COUNTS[curId] ??
      DEFAULT_FIGURE_PIECES;
    return arrangeShelves(
      asFigureProgress(),
      catalogue(),
      activePieces(),
      curTotal,
      DEFAULT_RHYTHM,
      s.pieceTotalByFigure
    );
  });

  return {
    childId: computed(() => state().childId),
    rawPoints: computed(() => state().rawPoints),
    consolidatedPoints: computed(() => state().consolidatedPoints),
    consolidatingProgress: computed(() => state().consolidatingProgress),
    unassignedCredits: computed(() => state().unassignedCredits),
    currentFigureId: computed(() => state().currentFigureId),
    mountedFigureIds: computed(() => state().mountedFigureIds),
    shelfFigureIds: computed(() => state().shelfFigureIds),
    hiddenShelfFigureIds: computed(() => state().hiddenShelfFigureIds),
    allocations: computed(() => state().allocations),
    seenPiecesByFigure: computed(() => state().seenPiecesByFigure),
    catalogue,
    isCurrentMounted: computed(() =>
      state().mountedFigureIds.includes(state().currentFigureId)
    ),
    activePieces,
    figurePipsTotal,
    figurePipsFilled,
    consolidatingDashOffset,
    creditPips,
    asFigureProgress,
    shelves,
  };
}
