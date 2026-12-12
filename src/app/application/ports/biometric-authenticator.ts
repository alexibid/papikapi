import { BiometricAvailability, BiometricResult } from '@domain/models/parent-lock';

export abstract class BiometricAuthenticator {
  abstract isAvailable(): Promise<BiometricAvailability>;
  abstract verify(reason: string): Promise<BiometricResult>;
}
