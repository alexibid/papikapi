import { DEFAULT_FIGURE_ID, SHIPPED_FIGURE_IDS } from '@domain/data/shipped-figures';
import { PointsState } from './points.state';

export function removeCustomFiguresFromState(
  state: PointsState,
  ids: readonly string[]
): PointsState {
  const removeSet = new Set(
    ids
      .map((id) => id.trim().toLowerCase())
      .filter((id) => id.length > 0 && !SHIPPED_FIGURE_IDS.includes(id))
  );
  if (removeSet.size === 0) return state;

  const customFigures = state.customFigures.filter((id) => !removeSet.has(id));
  const shelfFiltered = state.shelfFigureIds.filter((id) => !removeSet.has(id));
  const hiddenShelfFigureIds = state.hiddenShelfFigureIds.filter((id) => !removeSet.has(id));
  const mountedFigureIds = state.mountedFigureIds.filter((id) => !removeSet.has(id));
  const currentDeleted = removeSet.has(state.currentFigureId);
  const currentFigureId = currentDeleted ? DEFAULT_FIGURE_ID : state.currentFigureId;
  const shelfFigureIds =
    currentDeleted && !shelfFiltered.includes(DEFAULT_FIGURE_ID)
      ? [...shelfFiltered, DEFAULT_FIGURE_ID]
      : shelfFiltered;

  const changed =
    currentDeleted ||
    customFigures.length !== state.customFigures.length ||
    shelfFigureIds.length !== state.shelfFigureIds.length ||
    hiddenShelfFigureIds.length !== state.hiddenShelfFigureIds.length ||
    mountedFigureIds.length !== state.mountedFigureIds.length;

  if (!changed) return state;

  return {
    ...state,
    currentFigureId,
    customFigures,
    shelfFigureIds,
    hiddenShelfFigureIds,
    mountedFigureIds,
  };
}
