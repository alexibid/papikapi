import { ProgressRecord } from '@domain/models/progress-record';
import { PLINTH_PIECES } from '@domain/models/rhythm';
import { consolidatePoints } from '@domain/services/figure-cycle';
import { foldProgressRecords } from '@domain/services/progress-merge';
import { PointsState } from '@application/state/points.state';

export function restoreProgressFromRecords(
  currentState: PointsState,
  records: readonly ProgressRecord[],
  childId: string
): PointsState {
  const folded = foldProgressRecords(records, childId);
  if (!folded) {
    return currentState;
  }

  const { consolidated, consolidating } = consolidatePoints(folded.rawPoints);
  const seenPiecesByFigure: Record<string, number> = { ...currentState.seenPiecesByFigure };
  for (const figureId of folded.shelfFigureIds) {
    if (!(figureId in seenPiecesByFigure)) {
      seenPiecesByFigure[figureId] = PLINTH_PIECES;
    }
  }

  const customFigures = Array.from(
    new Set([...currentState.customFigures, ...folded.customFigures])
  );

  return {
    ...currentState,
    childId,
    rawPoints: folded.rawPoints,
    consolidatedPoints: consolidated,
    consolidatingProgress: consolidating,
    unassignedCredits: folded.unassignedCredits,
    currentFigureId: folded.currentFigureId,
    mountedFigureIds: folded.mountedFigureIds,
    shelfFigureIds: folded.shelfFigureIds,
    hiddenShelfFigureIds: folded.hiddenShelfFigureIds,
    allocations: folded.allocations,
    seenPiecesByFigure,
    customFigures,
  };
}
