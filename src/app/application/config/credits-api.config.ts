import { InjectionToken } from '@angular/core';
import { environment } from '@/environments/environment';
import { DEFAULT_CREDIT_PRODUCT_IDS } from '@domain/models/billing';

export const PAPIKAPI_API_BASE_URL = new InjectionToken<string>('PAPIKAPI_API_BASE_URL', {
  providedIn: 'root',
  factory: () => environment.apiBaseUrl,
});

export const GOOGLE_PLAY_PACKAGE_NAME = new InjectionToken<string>('GOOGLE_PLAY_PACKAGE_NAME', {
  providedIn: 'root',
  factory: () => 'com.ibid.papikapi',
});

export const CREDIT_PRODUCT_IDS = new InjectionToken<readonly string[]>('CREDIT_PRODUCT_IDS', {
  providedIn: 'root',
  factory: () => DEFAULT_CREDIT_PRODUCT_IDS,
});
