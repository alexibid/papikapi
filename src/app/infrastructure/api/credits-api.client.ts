import { Injectable, inject } from '@angular/core';
import { GoogleAuthService } from '@ibid/services';
import { PAPIKAPI_API_BASE_URL } from '@application/config/credits-api.config';
import {
  ConfirmGooglePlayPurchaseRequest,
  ConfirmPurchaseResult,
  CreditBalanceResult,
  RedeemVoucherRequest,
  RedeemVoucherResult,
} from '@domain/models/billing';

export class VoucherApiError extends Error {
  constructor(
    readonly status: number,
    readonly serverMessage: string
  ) {
    super(serverMessage);
    this.name = 'VoucherApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCreditBalanceResult(value: unknown): value is CreditBalanceResult {
  return isRecord(value) && typeof value['balance'] === 'number';
}

function isConfirmPurchaseResult(value: unknown): value is ConfirmPurchaseResult {
  return (
    isRecord(value) &&
    typeof value['balance'] === 'number' &&
    typeof value['creditsAdded'] === 'number' &&
    typeof value['alreadyProcessed'] === 'boolean'
  );
}

function isRedeemVoucherResult(value: unknown): value is RedeemVoucherResult {
  return (
    isRecord(value) &&
    typeof value['balance'] === 'number' &&
    typeof value['creditsAdded'] === 'number'
  );
}

@Injectable({ providedIn: 'root' })
export class CreditsApiClient {
  private readonly auth = inject(GoogleAuthService);
  private readonly baseUrl = inject(PAPIKAPI_API_BASE_URL);

  async getBalance(): Promise<CreditBalanceResult> {
    const response = await fetch(`${this.baseUrl}/api/v1/credits/balance`, {
      method: 'GET',
      headers: this.buildAuthHeaders(),
    });
    if (!response.ok) {
      throw new Error(`Failed to load credit balance (${response.status}).`);
    }
    const payload: unknown = await response.json();
    if (!isCreditBalanceResult(payload)) {
      throw new Error('Invalid credit balance response.');
    }
    return payload;
  }

  async confirmGooglePlayPurchase(
    request: ConfirmGooglePlayPurchaseRequest
  ): Promise<ConfirmPurchaseResult> {
    const response = await fetch(`${this.baseUrl}/api/v1/credits/purchase/google-play`, {
      method: 'POST',
      headers: {
        ...this.buildAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      throw new Error(`Failed to confirm Google Play purchase (${response.status}).`);
    }
    const payload: unknown = await response.json();
    if (!isConfirmPurchaseResult(payload)) {
      throw new Error('Invalid purchase confirmation response.');
    }
    return payload;
  }

  async redeemVoucher(request: RedeemVoucherRequest): Promise<RedeemVoucherResult> {
    const response = await fetch(`${this.baseUrl}/api/v1/credits/vouchers/redeem`, {
      method: 'POST',
      headers: {
        ...this.buildAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: request.code }),
    });
    if (!response.ok) {
      let serverMessage = '';
      try {
        const errorBody: unknown = await response.json();
        if (isRecord(errorBody) && typeof errorBody['message'] === 'string') {
          serverMessage = errorBody['message'].trim();
        }
      } catch {
        serverMessage = '';
      }
      if (serverMessage) {
        throw new VoucherApiError(response.status, serverMessage);
      }
      throw new Error(`Failed to redeem voucher (${response.status}).`);
    }
    const payload: unknown = await response.json();
    if (!isRedeemVoucherResult(payload)) {
      throw new Error('Invalid voucher redemption response.');
    }
    return payload;
  }

  private buildAuthHeaders(): Record<string, string> {
    const token = this.auth.idToken();
    if (!token) {
      throw new Error('Missing Google authentication token.');
    }
    return {
      Authorization: `Bearer ${token}`,
    };
  }
}
