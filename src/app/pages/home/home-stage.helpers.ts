import { DEFAULT_FIGURE_PIECES, SHIPPED_FIGURE_PIECE_COUNTS } from '@domain/data/shipped-figures';
import { PLINTH_PIECES } from '@domain/models/rhythm';

export function computeConsolidatingDashOffset(progress: number): string {
  const circumference = 56.548;
  const ratio = Math.max(0, Math.min(1, progress / 10));
  return `${circumference * (1 - ratio)}px`;
}

export function computeCreditPips(
  count: number
): readonly { readonly id: string; readonly filled: boolean }[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `credit-pip-${index}`,
    filled: true,
  }));
}

export function computeFigurePipsFilled(params: {
  readonly built: number;
  readonly total: number;
  readonly totalFigPieces: number;
  readonly allocated: number;
  readonly overridePieces: number;
}): number {
  if (params.built >= params.total && params.total > PLINTH_PIECES) {
    return params.totalFigPieces;
  }
  if (params.overridePieces < 0 && params.allocated <= 0) return 0;
  const builtFigPieces = Math.max(0, params.built - PLINTH_PIECES);
  return Math.min(Math.max(0, params.totalFigPieces - 1), Math.max(1, builtFigPieces));
}

export function defaultPiecesForFigure(
  figureId: string,
  pieceTotalByFigure: Readonly<Record<string, number>>
): number {
  return (
    pieceTotalByFigure[figureId] ??
    SHIPPED_FIGURE_PIECE_COUNTS[figureId] ??
    DEFAULT_FIGURE_PIECES
  );
}
