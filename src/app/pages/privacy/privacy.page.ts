import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  CardComponent,
  DividerComponent,
  HandDrawnDirective,
  IconButtonComponent,
} from 'ibid-ui';
import { I18nService } from '@ibid/services';
import { PictogramComponent } from '@ui/atoms/pictogram/pictogram';

interface PrivacySection {
  readonly titleKey: string;
  readonly bodyKey: string;
}

const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  { titleKey: 'privacyIntroTitle', bodyKey: 'privacyIntroBody' },
  { titleKey: 'privacyDataTitle', bodyKey: 'privacyDataBody' },
  { titleKey: 'privacyVoiceTitle', bodyKey: 'privacyVoiceBody' },
  { titleKey: 'privacyBillingTitle', bodyKey: 'privacyBillingBody' },
  { titleKey: 'privacyContactTitle', bodyKey: 'privacyContactBody' },
];

@Component({
  selector: 'papikapi-privacy-page',
  standalone: true,
  imports: [
    ButtonComponent,
    CardComponent,
    DividerComponent,
    HandDrawnDirective,
    IconButtonComponent,
    PictogramComponent,
  ],
  templateUrl: './privacy.page.html',
  styleUrl: './privacy.page.scss',
})
export class PrivacyPage {
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  protected readonly sections = PRIVACY_SECTIONS;

  protected goToShowcase(): void {
    void this.router.navigateByUrl('/showcase');
  }
}
