import { environment } from '@/environments/environment';
import { canonicalFigureId } from '@domain/data/shipped-figures';

const FIGURES_ROOT = '/figures';

export function figureAssemblyUrl(figureId: string): string {
  return `${FIGURES_ROOT}/${figureId}/assembly.json`;
}

export function figureModelUrl(figureId: string): string {
  return `${FIGURES_ROOT}/${figureId}/model.glb`;
}

export function figurePdfUrl(figureId: string): string {
  return `${FIGURES_ROOT}/${figureId}/sheets.pdf`;
}

export function figurePreviewUrl(
  figureId: string,
  image = 'preview-three-quarter.webp'
): string {
  return `${FIGURES_ROOT}/${canonicalFigureId(figureId)}/${image}`;
}

export interface FigureAsset {
  readonly figureId: string;
  readonly file: string;
}

export function parseFigureUrl(url: string): FigureAsset | null {
  const match = url.match(/^\/figures\/([^/]+)\/([^?]+)/);
  return match ? { figureId: match[1], file: match[2] } : null;
}

export function studioFigureUrl(asset: FigureAsset): string {
  return `${environment.studioBaseUrl}/models/${asset.figureId}/${asset.file}`;
}

export function isStaticAsset(response: Response): boolean {
  const type = response.headers.get('content-type') ?? '';
  return response.ok && !type.includes('text/html');
}
