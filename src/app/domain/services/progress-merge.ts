import { DEFAULT_FIGURE_ID, canonicalFigureId } from '../data/shipped-figures';
import { ProgressRecord } from '../models/progress-record';

export interface RestoredChildProgress {
  readonly rawPoints: number;
  readonly unassignedCredits: number;
  readonly currentFigureId: string;
  readonly mountedFigureIds: readonly string[];
  readonly shelfFigureIds: readonly string[];
  readonly hiddenShelfFigureIds: readonly string[];
  readonly allocations: Readonly<Record<string, number>>;
  readonly customFigures: readonly string[];
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function mergeProgressCsv(
  localRows: readonly ProgressRecord[],
  remoteRows: readonly ProgressRecord[]
): readonly ProgressRecord[] {
  const byId = new Map<string, ProgressRecord>();
  for (const row of remoteRows) {
    if (!byId.has(row.eventId)) {
      byId.set(row.eventId, row);
    }
  }
  for (const row of localRows) {
    if (!byId.has(row.eventId)) {
      byId.set(row.eventId, row);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      compareStrings(a.timestampIso, b.timestampIso) ||
      compareStrings(a.eventId, b.eventId)
  );
}

function readPayload(payloadJson: string): Readonly<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export function foldProgressRecords(
  records: readonly ProgressRecord[],
  childId: string
): RestoredChildProgress | undefined {
  const childRecords = records.filter((record) => record.childId === childId);
  if (childRecords.length === 0) {
    return undefined;
  }

  let rawPoints = 0;
  let unassignedCredits = 0;
  let currentFigureId = DEFAULT_FIGURE_ID;
  const mountedSet = new Set<string>();
  const shelfSet = new Set<string>([DEFAULT_FIGURE_ID]);
  const hiddenSet = new Set<string>();
  const customSet = new Set<string>();
  const allocations: Record<string, number> = { [DEFAULT_FIGURE_ID]: 0 };

  for (const record of childRecords) {
    const payload = readPayload(record.payloadJson);
    const figureRaw = typeof payload['figureId'] === 'string' ? canonicalFigureId(payload['figureId']) : '';

    switch (record.eventType) {
      case 'points_awarded':
        rawPoints = Math.max(0, rawPoints + record.pointsDelta);
        if (figureRaw) {
          allocations[figureRaw] = Math.max(0, (allocations[figureRaw] ?? 0) + record.pointsDelta);
          shelfSet.add(figureRaw);
          hiddenSet.delete(figureRaw);
        }
        break;
      case 'points_allocated':
        if (figureRaw) {
          allocations[figureRaw] = Math.max(0, (allocations[figureRaw] ?? 0) + record.pointsDelta);
          unassignedCredits = Math.max(0, unassignedCredits - record.pointsDelta);
          shelfSet.add(figureRaw);
        }
        break;
      case 'points_reclaimed':
        if (figureRaw) {
          const delta = Math.abs(record.pointsDelta);
          allocations[figureRaw] = Math.max(0, (allocations[figureRaw] ?? 0) - delta);
          unassignedCredits += delta;
        }
        break;
      case 'credit_set':
        unassignedCredits = Math.max(0, record.pointsDelta);
        break;
      case 'figure_chosen':
        if (figureRaw) {
          currentFigureId = figureRaw;
          shelfSet.add(figureRaw);
          hiddenSet.delete(figureRaw);
          mountedSet.delete(figureRaw);
        }
        break;
      case 'figure_mounted':
        if (figureRaw) {
          mountedSet.add(figureRaw);
          shelfSet.add(figureRaw);
        }
        break;
      case 'figure_removed':
        if (figureRaw) {
          hiddenSet.add(figureRaw);
        }
        break;
      case 'custom_registered': {
        const ids = Array.isArray(payload['ids']) ? payload['ids'] : [];
        for (const id of ids) {
          if (typeof id === 'string' && id.trim()) {
            customSet.add(canonicalFigureId(id));
          }
        }
        break;
      }
      case 'child_loaded':
        break;
    }
  }

  return {
    rawPoints,
    unassignedCredits,
    currentFigureId,
    mountedFigureIds: Array.from(mountedSet),
    shelfFigureIds: Array.from(shelfSet),
    hiddenShelfFigureIds: Array.from(hiddenSet),
    allocations,
    customFigures: Array.from(customSet),
  };
}
