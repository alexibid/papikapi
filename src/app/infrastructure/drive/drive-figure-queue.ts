import { FigureDisplayNames } from '@ibid/utils';
import { CatalogueFigure, catalogueFiguresOf } from '@domain/models/catalogue-figure';

export const PENDING_FIGURES_KEY = 'papikapi.drive.pending-figures';
export const KNOWN_FIGURES_KEY = 'papikapi.drive.known-figures';

export interface PendingDriveFigure {
  readonly figureId: string;
  readonly displayName?: FigureDisplayNames;
  readonly queuedAtIso: string;
}

function normalizeId(figureId: string): string {
  return figureId.trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDisplayNames(value: unknown): value is FigureDisplayNames {
  if (!isRecord(value)) return false;
  return typeof value['pt'] === 'string' && typeof value['en'] === 'string';
}

export function isPendingDriveFigure(value: unknown): value is PendingDriveFigure {
  if (!isRecord(value)) return false;
  if (typeof value['figureId'] !== 'string' || value['figureId'].trim().length === 0) return false;
  if (typeof value['queuedAtIso'] !== 'string') return false;
  if (value['displayName'] !== undefined && !isDisplayNames(value['displayName'])) return false;
  return true;
}

export function readPendingFigures(): readonly PendingDriveFigure[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PENDING_FIGURES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: PendingDriveFigure[] = [];
    for (const item of parsed) {
      if (!isPendingDriveFigure(item)) continue;
      const id = normalizeId(item.figureId);
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({ ...item, figureId: id });
    }
    return result;
  } catch {
    return [];
  }
}

export function writePendingFigures(figures: readonly PendingDriveFigure[]): void {
  if (typeof localStorage === 'undefined') return;
  const seen = new Set<string>();
  const deduped: PendingDriveFigure[] = [];
  for (const fig of figures) {
    const id = normalizeId(fig.figureId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push({ ...fig, figureId: id });
  }
  localStorage.setItem(PENDING_FIGURES_KEY, JSON.stringify(deduped));
}

export function enqueuePendingFigure(entry: PendingDriveFigure): readonly PendingDriveFigure[] {
  const id = normalizeId(entry.figureId);
  if (!id) return readPendingFigures();
  const current = readPendingFigures();
  if (current.some((item) => item.figureId === id)) {
    return current;
  }
  const next = [...current, { ...entry, figureId: id }];
  writePendingFigures(next);
  return next;
}

export function removePendingFigure(figureId: string): readonly PendingDriveFigure[] {
  const id = normalizeId(figureId);
  const next = readPendingFigures().filter((item) => item.figureId !== id);
  writePendingFigures(next);
  return next;
}

export function hasPendingFigure(figureId: string): boolean {
  const id = normalizeId(figureId);
  return readPendingFigures().some((item) => item.figureId === id);
}

export function readKnownFigures(): readonly CatalogueFigure[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KNOWN_FIGURES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const figures = catalogueFiguresOf(parsed);
    const seen = new Set<string>();
    const deduped: CatalogueFigure[] = [];
    for (const fig of figures) {
      const id = normalizeId(fig.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      deduped.push({ ...fig, id });
    }
    return deduped;
  } catch {
    return [];
  }
}

export function writeKnownFigures(figures: readonly CatalogueFigure[]): void {
  if (typeof localStorage === 'undefined') return;
  const seen = new Set<string>();
  const deduped: CatalogueFigure[] = [];
  for (const fig of figures) {
    const id = normalizeId(fig.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push({ ...fig, id });
  }
  localStorage.setItem(KNOWN_FIGURES_KEY, JSON.stringify(deduped));
}

export function upsertKnownFigures(figures: readonly CatalogueFigure[]): readonly CatalogueFigure[] {
  const byId = new Map<string, CatalogueFigure>();
  for (const fig of readKnownFigures()) {
    byId.set(fig.id, fig);
  }
  for (const fig of figures) {
    const id = normalizeId(fig.id);
    if (!id) continue;
    byId.set(id, { ...fig, id });
  }
  const next = Array.from(byId.values());
  writeKnownFigures(next);
  return next;
}

export function removeKnownFigures(ids: readonly string[]): readonly CatalogueFigure[] {
  const removeSet = new Set(ids.map(normalizeId).filter((id) => id.length > 0));
  if (removeSet.size === 0) return readKnownFigures();
  const next = readKnownFigures().filter((fig) => !removeSet.has(fig.id));
  writeKnownFigures(next);
  return next;
}

export function isKnownCustomFigure(figureId: string): boolean {
  const id = normalizeId(figureId);
  return readKnownFigures().some((fig) => fig.id === id) || hasPendingFigure(id);
}
