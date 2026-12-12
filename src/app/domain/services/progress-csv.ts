import {
  PROGRESS_CSV_HEADER,
  ProgressRecord,
  isProgressEventType,
} from '../models/progress-record';
import { ProgressSyncError } from '../models/progress-sync-errors';

const EXPECTED_COLUMN_COUNT = 7;

function escapeCsvCell(value: string): string {
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeProgressCsv(records: readonly ProgressRecord[]): string {
  const lines: string[] = [PROGRESS_CSV_HEADER];
  for (const record of records) {
    lines.push(
      [
        escapeCsvCell(record.eventId),
        escapeCsvCell(record.timestampIso),
        escapeCsvCell(record.actorSub),
        escapeCsvCell(record.childId),
        escapeCsvCell(record.eventType),
        String(record.pointsDelta),
        escapeCsvCell(record.payloadJson),
      ].join(',')
    );
  }
  return `${lines.join('\n')}\n`;
}

function splitCsvRows(text: string): readonly (readonly string[])[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      currentCell = '';
      if (currentRow.length > 1 || currentRow[0] !== '') {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentCell += char;
    }
  }

  if (inQuotes) {
    throw new ProgressSyncError('corrupted_csv', 'Unterminated quoted field in progress CSV.');
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}

function parseRow(cells: readonly string[]): ProgressRecord {
  if (cells.length !== EXPECTED_COLUMN_COUNT) {
    throw new ProgressSyncError('corrupted_csv', 'Invalid column count in progress CSV row.');
  }

  const [eventId, timestampIso, actorSub, childId, eventType, pointsRaw, payloadJson] = cells;

  if (!eventId.trim() || !childId.trim()) {
    throw new ProgressSyncError('corrupted_csv', 'Missing required identifier in progress CSV.');
  }

  if (Number.isNaN(Date.parse(timestampIso))) {
    throw new ProgressSyncError('corrupted_csv', 'Invalid timestamp in progress CSV.');
  }

  if (!isProgressEventType(eventType)) {
    throw new ProgressSyncError('corrupted_csv', `Unknown event_type in progress CSV: ${eventType}`);
  }

  const pointsDelta = Number(pointsRaw);
  if (!Number.isFinite(pointsDelta) || !Number.isInteger(pointsDelta)) {
    throw new ProgressSyncError('corrupted_csv', 'Invalid points_delta in progress CSV.');
  }

  try {
    JSON.parse(payloadJson);
  } catch {
    throw new ProgressSyncError('corrupted_csv', 'Invalid payload_json in progress CSV.');
  }

  return {
    eventId,
    timestampIso,
    actorSub,
    childId,
    eventType,
    pointsDelta,
    payloadJson,
  };
}

export function parseProgressCsv(csvText: string): readonly ProgressRecord[] {
  const normalized = csvText.replace(/^\uFEFF/, '');
  if (!normalized.trim()) {
    throw new ProgressSyncError('corrupted_csv', 'Progress CSV is empty.');
  }

  const rows = splitCsvRows(normalized);
  if (rows.length === 0) {
    throw new ProgressSyncError('corrupted_csv', 'Progress CSV has no header.');
  }

  const headerLine = rows[0].join(',');
  if (headerLine !== PROGRESS_CSV_HEADER) {
    throw new ProgressSyncError('corrupted_csv', 'Progress CSV header does not match schema.');
  }

  return rows.slice(1).map(parseRow);
}
