import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  CardComponent,
  DividerComponent,
  HandDrawnDirective,
  ScrimComponent,
} from 'ibid-ui';
import { I18nService } from '@ibid/services';
import { GdprConsentService } from '@application/services/gdpr-consent.service';

@Component({
  selector: 'papikapi-gdpr-consent-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    CardComponent,
    DividerComponent,
    HandDrawnDirective,
    ScrimComponent,
  ],
  templateUrl: './gdpr-consent-modal.html',
  styleUrl: './gdpr-consent-modal.scss',
})
export class GdprConsentModalComponent {
  protected readonly i18n = inject(I18nService);
  private readonly gdprConsent = inject(GdprConsentService);
  private readonly router = inject(Router);

  protected accept(): void {
    void this.gdprConsent.acceptConsent();
  }

  protected decline(): void {
    void this.gdprConsent.declineConsent();
  }

  protected openPrivacy(): void {
    void this.router.navigateByUrl('/privacy');
  }
}
