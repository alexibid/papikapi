import { InjectionToken } from '@angular/core';
import { environment } from '@/environments/environment';

export const FIGURE_ASSETS_BASE_URL = new InjectionToken<string>('FIGURE_ASSETS_BASE_URL', {
  providedIn: 'root',
  factory: () => environment.figuresAssetsBaseUrl,
});
