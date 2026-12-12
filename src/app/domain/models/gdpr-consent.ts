export const PRIVACY_POLICY_URL = 'https://ibid-papikapi.web.app/privacy';
export const CURRENT_CONSENT_POLICY_VERSION = '2026-12';

export interface GdprConsentRecord {
  readonly accepted: boolean;
  readonly policyVersion: string;
  readonly timestampIso: string;
}

export function isGdprConsentRecord(value: unknown): value is GdprConsentRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['accepted'] === 'boolean' &&
    typeof candidate['policyVersion'] === 'string' &&
    candidate['policyVersion'].length > 0 &&
    typeof candidate['timestampIso'] === 'string' &&
    candidate['timestampIso'].length > 0
  );
}
