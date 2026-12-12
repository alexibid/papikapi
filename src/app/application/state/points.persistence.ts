import { FigureProgress } from '@domain/models/figure-progress';
import { PLINTH_PIECES } from '@domain/models/rhythm';
import { PointsState, saveStateToStorage } from './points.state';

export function stateToProgress(state: PointsState): FigureProgress {
  const curId = state.currentFigureId;
  return {
    currentId: curId,
    mountedIds: state.mountedFigureIds,
    baselinePoints: state.rawPoints,
    seenPieces: state.seenPiecesByFigure[curId] ?? PLINTH_PIECES,
    seenPiecesByFigure: state.seenPiecesByFigure,
    unassignedCredit: state.unassignedCredits,
    consolidatingProgress: state.consolidatingProgress,
    allocations: state.allocations,
    shelfIds: state.shelfFigureIds,
    hiddenShelfIds: state.hiddenShelfFigureIds,
  };
}

export function persistPointsState(state: PointsState): PointsState {
  saveStateToStorage(state);
  return state;
}
