import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  BiometricAuthError,
  BiometryType,
  NativeBiometric,
} from '@capgo/capacitor-native-biometric';
import { BiometricAuthenticator } from '@application/ports/biometric-authenticator';
import {
  BiometricAvailability,
  BiometricResult,
  BiometryKind,
} from '@domain/models/parent-lock';

function mapBiometryType(type: BiometryType): BiometryKind {
  switch (type) {
    case BiometryType.FACE_ID:
    case BiometryType.FACE_AUTHENTICATION:
      return 'faceId';
    case BiometryType.TOUCH_ID:
      return 'touchId';
    case BiometryType.FINGERPRINT:
      return 'fingerprint';
    case BiometryType.MULTIPLE:
    case BiometryType.IRIS_AUTHENTICATION:
      return 'biometric';
    default:
      return 'none';
  }
}

function readErrorCode(err: unknown): number {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { readonly code: unknown }).code;
    if (typeof code === 'number') return code;
  }
  return BiometricAuthError.UNKNOWN_ERROR;
}

@Injectable({ providedIn: 'root' })
export class NativeBiometricAuthenticator extends BiometricAuthenticator {
  async isAvailable(): Promise<BiometricAvailability> {
    if (!Capacitor.isNativePlatform()) {
      return { available: false, kind: 'none' };
    }
    try {
      const result = await NativeBiometric.isAvailable({ useFallback: false });
      if (!result.isAvailable) {
        return { available: false, kind: 'none' };
      }
      const kind = mapBiometryType(result.biometryType);
      return {
        available: kind !== 'none',
        kind,
      };
    } catch {
      return { available: false, kind: 'none' };
    }
  }

  async verify(reason: string): Promise<BiometricResult> {
    if (!Capacitor.isNativePlatform()) {
      return 'unavailable';
    }
    try {
      await NativeBiometric.verifyIdentity({
        reason,
        useFallback: false,
      });
      return 'matched';
    } catch (err: unknown) {
      const code = readErrorCode(err);
      if (
        code === BiometricAuthError.USER_CANCEL ||
        code === BiometricAuthError.APP_CANCEL ||
        code === BiometricAuthError.SYSTEM_CANCEL ||
        code === BiometricAuthError.USER_FALLBACK
      ) {
        return 'cancelled';
      }
      if (
        code === BiometricAuthError.BIOMETRICS_UNAVAILABLE ||
        code === BiometricAuthError.BIOMETRICS_NOT_ENROLLED ||
        code === BiometricAuthError.PASSCODE_NOT_SET
      ) {
        return 'unavailable';
      }
      return 'failed';
    }
  }
}
