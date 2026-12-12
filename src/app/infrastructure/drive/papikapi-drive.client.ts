import { Injectable, inject } from '@angular/core';
import { GoogleAuthService } from '@ibid/services';
import { CatalogueFigure, catalogueFiguresOf } from '@domain/models/catalogue-figure';
import { PROGRESS_CSV_HEADER } from '@domain/models/progress-record';
import { ProgressSyncError } from '@domain/models/progress-sync-errors';
import {
  DRIVE_FILES_URL,
  DRIVE_UPLOAD_URL,
  FOLDER_MIME_TYPE,
  authHeaders,
  downloadDriveBlob,
  escapeDriveQuery,
  findDriveFileInFolder,
  findOrCreateDriveFolder,
  listDriveFiles,
  uploadMultipartDriveFile,
} from './drive-http';

const ROOT_FOLDER_NAME = 'Papikapi';
const FIGURES_FOLDER_NAME = 'figures';
const PROGRESS_FILE_NAME = 'progress.csv';
const META_FILE_NAME = 'meta.json';

export interface PapikapiDriveWorkspace {
  readonly folderId: string;
  readonly figuresFolderId: string;
  readonly fileId: string;
  readonly createdFile: boolean;
}

export interface DriveFileContent {
  readonly csvText: string;
  readonly etag: string;
}

export interface DriveFigureAssetFile {
  readonly fileName: string;
  readonly mimeType: string;
  readonly blob: Blob;
}

export interface DriveFigureBundle {
  readonly figureId: string;
  readonly meta: CatalogueFigure;
  readonly files: readonly DriveFigureAssetFile[];
}

interface DriveFileMetadata {
  readonly id?: string;
  readonly trashed?: boolean;
}

@Injectable({ providedIn: 'root' })
export class PapikapiDriveClient {
  private readonly auth = inject(GoogleAuthService);

  async ensureWorkspace(): Promise<PapikapiDriveWorkspace> {
    const headers = authHeaders(this.auth);
    const folderId = await findOrCreateDriveFolder(headers, ROOT_FOLDER_NAME);
    const figuresFolderId = await findOrCreateDriveFolder(headers, FIGURES_FOLDER_NAME, folderId);
    const existingFileId = await findDriveFileInFolder(headers, PROGRESS_FILE_NAME, folderId);

    if (existingFileId) {
      return {
        folderId,
        figuresFolderId,
        fileId: existingFileId,
        createdFile: false,
      };
    }

    const fileId = await uploadMultipartDriveFile(
      headers,
      { name: PROGRESS_FILE_NAME, mimeType: 'text/csv', parents: [folderId] },
      `${PROGRESS_CSV_HEADER}\n`
    );
    return {
      folderId,
      figuresFolderId,
      fileId,
      createdFile: true,
    };
  }

  async recreateProgressFile(folderId: string, csvText: string): Promise<string> {
    const headers = authHeaders(this.auth);
    return uploadMultipartDriveFile(
      headers,
      { name: PROGRESS_FILE_NAME, mimeType: 'text/csv', parents: [folderId] },
      csvText
    );
  }

  async downloadProgressCsv(fileId: string): Promise<DriveFileContent> {
    const headers = authHeaders(this.auth);
    const metaResponse = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?fields=id,trashed`, {
      headers,
    });
    if (metaResponse.status === 404) {
      throw new ProgressSyncError('remote_deleted', 'Remote progress file was not found.');
    }
    if (!metaResponse.ok) {
      throw new ProgressSyncError('drive_api_error', `Failed to read remote metadata: ${metaResponse.status}`);
    }
    const meta = (await metaResponse.json()) as DriveFileMetadata;
    if (meta.trashed) {
      throw new ProgressSyncError('remote_deleted', 'Remote progress file was moved to trash.');
    }

    const mediaResponse = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
      headers,
    });
    if (mediaResponse.status === 404) {
      throw new ProgressSyncError('remote_deleted', 'Remote progress file was deleted.');
    }
    if (!mediaResponse.ok) {
      throw new ProgressSyncError('drive_api_error', `Failed to download progress CSV: ${mediaResponse.status}`);
    }

    const etag = mediaResponse.headers.get('ETag') ?? '';
    const csvText = await mediaResponse.text();
    return { csvText, etag };
  }

  async uploadProgressCsv(fileId: string, csvText: string, etag: string): Promise<string> {
    const baseHeaders = authHeaders(this.auth);
    const headers: Record<string, string> = {
      ...baseHeaders,
      'Content-Type': 'text/csv; charset=UTF-8',
    };
    if (etag) {
      headers['If-Match'] = etag;
    }

    const response = await fetch(
      `${DRIVE_UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers,
        body: csvText,
      }
    );

    if (response.status === 412) {
      throw new ProgressSyncError('conflict_412', 'Remote progress file changed concurrently.');
    }
    if (response.status === 404) {
      throw new ProgressSyncError('remote_deleted', 'Remote progress file was deleted.');
    }
    if (!response.ok) {
      throw new ProgressSyncError('drive_api_error', `Failed to upload progress CSV: ${response.status}`);
    }

    return response.headers.get('ETag') ?? '';
  }

  async listFigureIds(figuresFolderId: string): Promise<readonly string[]> {
    const headers = authHeaders(this.auth);
    const files = await listDriveFiles(
      headers,
      `'${escapeDriveQuery(figuresFolderId)}' in parents and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`
    );
    return files.map((file) => file.name.trim().toLowerCase()).filter((name) => name.length > 0);
  }

  async hasFigure(figuresFolderId: string, figureId: string): Promise<boolean> {
    const headers = authHeaders(this.auth);
    const files = await listDriveFiles(
      headers,
      `name = '${escapeDriveQuery(figureId)}' and '${escapeDriveQuery(figuresFolderId)}' in parents and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`
    );
    return files.length > 0;
  }

  async uploadFigure(figuresFolderId: string, bundle: DriveFigureBundle): Promise<boolean> {
    if (await this.hasFigure(figuresFolderId, bundle.figureId)) {
      return false;
    }
    const headers = authHeaders(this.auth);
    const figureFolderId = await findOrCreateDriveFolder(headers, bundle.figureId, figuresFolderId);
    await uploadMultipartDriveFile(
      headers,
      { name: META_FILE_NAME, mimeType: 'application/json', parents: [figureFolderId] },
      JSON.stringify(bundle.meta)
    );
    for (const file of bundle.files) {
      await uploadMultipartDriveFile(
        headers,
        { name: file.fileName, mimeType: file.mimeType, parents: [figureFolderId] },
        file.blob
      );
    }
    return true;
  }

  async downloadFigureAsset(
    figuresFolderId: string,
    figureId: string,
    fileName: string
  ): Promise<Blob | null> {
    const headers = authHeaders(this.auth);
    const figureFolderId = await findDriveFileInFolder(headers, figureId, figuresFolderId);
    if (!figureFolderId) return null;
    const fileId = await findDriveFileInFolder(headers, fileName, figureFolderId);
    if (!fileId) return null;
    return downloadDriveBlob(headers, fileId);
  }

  async downloadFigureMeta(
    figuresFolderId: string,
    figureId: string
  ): Promise<CatalogueFigure | null> {
    const blob = await this.downloadFigureAsset(figuresFolderId, figureId, META_FILE_NAME);
    if (!blob) return null;
    try {
      const parsed: unknown = JSON.parse(await blob.text());
      return catalogueFiguresOf([parsed])[0] ?? null;
    } catch {
      return null;
    }
  }
}
