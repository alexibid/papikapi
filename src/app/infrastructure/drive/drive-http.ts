import { GoogleAuthService } from '@ibid/services';
import { ProgressSyncError } from '@domain/models/progress-sync-errors';

export const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
export const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

export interface DriveFileEntry {
  readonly id: string;
  readonly name: string;
  readonly mimeType?: string;
  readonly trashed?: boolean;
}

export interface DriveUploadMetadata {
  readonly name: string;
  readonly mimeType: string;
  readonly parents: readonly string[];
}

interface DriveListResponse {
  readonly files?: readonly DriveFileEntry[];
}

export function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function authHeaders(auth: GoogleAuthService): Record<string, string> {
  const token = auth.accessToken();
  if (!token || !auth.isAuthenticated()) {
    throw new ProgressSyncError('unauthenticated', 'Google authentication is required.');
  }
  return { Authorization: `Bearer ${token}` };
}

export async function listDriveFiles(
  headers: Record<string, string>,
  query: string
): Promise<readonly DriveFileEntry[]> {
  const response = await fetch(
    `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType,trashed)&spaces=drive`,
    { headers }
  );
  if (!response.ok) {
    throw new ProgressSyncError('drive_api_error', `Failed to list Drive files: ${response.status}`);
  }
  const data = (await response.json()) as DriveListResponse;
  return data.files ?? [];
}

export async function findOrCreateDriveFolder(
  headers: Record<string, string>,
  name: string,
  parentId?: string
): Promise<string> {
  const escaped = escapeDriveQuery(name);
  const parentClause = parentId ? ` and '${escapeDriveQuery(parentId)}' in parents` : ` and 'root' in parents`;
  const files = await listDriveFiles(
    headers,
    `name = '${escaped}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false${parentClause}`
  );
  if (files.length > 0) {
    return files[0].id;
  }

  const body: { readonly name: string; readonly mimeType: string; readonly parents?: readonly string[] } = {
    name,
    mimeType: FOLDER_MIME_TYPE,
    parents: parentId ? [parentId] : undefined,
  };
  const createResponse = await fetch(DRIVE_FILES_URL, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(body),
  });
  if (!createResponse.ok) {
    throw new ProgressSyncError('drive_api_error', `Failed to create folder '${name}': ${createResponse.status}`);
  }
  const created = (await createResponse.json()) as { readonly id: string };
  return created.id;
}

export async function findDriveFileInFolder(
  headers: Record<string, string>,
  name: string,
  parentId: string
): Promise<string | undefined> {
  const files = await listDriveFiles(
    headers,
    `name = '${escapeDriveQuery(name)}' and '${escapeDriveQuery(parentId)}' in parents and trashed = false`
  );
  return files.length > 0 ? files[0].id : undefined;
}

export async function uploadMultipartDriveFile(
  headers: Record<string, string>,
  metadata: DriveUploadMetadata,
  content: Blob | string
): Promise<string> {
  const boundary = `papikapi_boundary_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const preamble =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${metadata.mimeType}\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;
  const body = new Blob([preamble, content, epilogue]);

  const response = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!response.ok) {
    throw new ProgressSyncError('drive_api_error', `Failed to create '${metadata.name}': ${response.status}`);
  }
  const created = (await response.json()) as { readonly id: string };
  return created.id;
}

export async function downloadDriveBlob(
  headers: Record<string, string>,
  fileId: string
): Promise<Blob | null> {
  const response = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
    headers,
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new ProgressSyncError('drive_api_error', `Failed to download Drive file: ${response.status}`);
  }
  return response.blob();
}
