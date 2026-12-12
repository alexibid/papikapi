import {
  BiometryKind,
  GateFeedbackKind,
  GateStep,
} from '@domain/models/parent-lock';

const DEFAULT_ADULT_ROUTE = '/pais';
const ALLOWED_RETURN_ROUTES: readonly string[] = ['/pais', '/diario', '/creditos'];

export function resolveGateTitleKey(step: GateStep): string {
  switch (step) {
    case 'setup-google':
      return 'gateSetupGoogleTitle';
    case 'setup-pin':
      return 'gateSetupPinTitle';
    case 'setup-pin-confirm':
      return 'gateConfirmPinTitle';
    case 'reset-pin':
      return 'gateResetPinTitle';
    case 'reset-pin-confirm':
      return 'gateResetPinConfirmTitle';
    default:
      return 'gateTitle';
  }
}

export function resolveGateSubtitleKey(step: GateStep): string {
  switch (step) {
    case 'setup-google':
      return 'gateSetupGoogleHint';
    case 'setup-pin':
      return 'gateSetupPinHint';
    case 'setup-pin-confirm':
    case 'reset-pin-confirm':
      return 'gateConfirmPinHint';
    default:
      return '';
  }
}

export function resolveBiometricLabelKey(kind: BiometryKind): string {
  switch (kind) {
    case 'faceId':
      return 'gateBiometricFaceId';
    case 'touchId':
      return 'gateBiometricTouchId';
    case 'fingerprint':
      return 'gateBiometricFingerprint';
    default:
      return 'gateBiometricGeneric';
  }
}

export function resolveFeedbackKey(feedback: GateFeedbackKind | ''): string {
  switch (feedback) {
    case 'wrong-pin':
      return 'gateWrongPin';
    case 'pin-mismatch':
      return 'gatePinMismatch';
    case 'locked-out':
      return 'gateLockedOut';
    case 'biometric-failed':
      return 'gateBiometricFailed';
    case 'google-cancelled':
      return 'gateGoogleCancelled';
    case 'google-mismatch':
      return 'gateGoogleMismatch';
    case 'google-error':
      return 'gateGoogleError';
    default:
      return '';
  }
}

export function resolveTargetRoute(requested: string): string {
  return ALLOWED_RETURN_ROUTES.some((route) => requested.startsWith(route))
    ? requested
    : DEFAULT_ADULT_ROUTE;
}
