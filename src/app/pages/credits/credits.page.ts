import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  FormFieldComponent,
  HandDrawnDirective,
  IconButtonComponent,
  TextInputComponent,
} from 'ibid-ui';
import { I18nService } from '@ibid/services';
import { CreditsService } from '@application/services/credits.service';
import { PictogramComponent } from '@ui/atoms/pictogram/pictogram';

@Component({
  selector: 'papikapi-credit-store-page',
  standalone: true,
  imports: [
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    FormFieldComponent,
    HandDrawnDirective,
    IconButtonComponent,
    PictogramComponent,
    TextInputComponent,
  ],
  templateUrl: './credits.page.html',
  styleUrl: './credits.page.scss',
})
export class CreditStorePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly credits = inject(CreditsService);
  private readonly router = inject(Router);
  protected readonly voucherCode = signal('');

  protected readonly balanceLabel = computed(() => {
    const balance = this.credits.balance();
    if (balance === null) {
      return this.i18n.translate('creditsBalanceUnknown');
    }
    return this.i18n.translate('creditsBalanceValue').replace('{{count}}', String(balance));
  });

  protected readonly voucherFeedbackMessage = computed(() => {
    const feedback = this.credits.voucherFeedback();
    if (!feedback) {
      return '';
    }
    if (feedback.kind === 'success') {
      return this.i18n
        .translate('creditsVoucherSuccess')
        .replace('{{count}}', String(feedback.creditsAdded));
    }
    if (feedback.reason) {
      return feedback.reason;
    }
    return this.i18n.translate(feedback.messageKey ?? 'creditsVoucherError');
  });

  ngOnInit(): void {
    this.credits.clearVoucherFeedback();
    void this.credits.initializeStore();
  }

  protected goBack(): void {
    void this.router.navigateByUrl('/pais');
  }

  protected buy(productId: string): void {
    void this.credits.purchase(productId);
  }

  protected onVoucherCodeChange(value: string): void {
    this.voucherCode.set(value);
    if (this.credits.voucherFeedback()) {
      this.credits.clearVoucherFeedback();
    }
  }

  protected async redeem(): Promise<void> {
    const redeemed = await this.credits.redeemVoucher(this.voucherCode());
    if (redeemed) {
      this.voucherCode.set('');
    }
  }
}
