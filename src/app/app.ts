import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { I18nService } from '@ibid/services';
import { CreditsService } from '@application/services/credits.service';
import { GdprConsentService } from '@application/services/gdpr-consent.service';
import { ParentLockService } from '@application/services/parent-lock.service';
import { ButtonComponent, HeaderComponent } from 'ibid-ui';
import { StickerComponent } from '@ui/atoms/sticker/sticker';
import { GdprConsentModalComponent } from '@ui/organisms/gdpr-consent-modal/gdpr-consent-modal';

const NAV_OFFSET_PROPERTY = '--header-nav-offset';
const HEADER_SHELL_SELECTOR = '.o-header-shell';
const DIARY_ROUTE = '/diario';
const GATE_ROUTE = '/adultos';
const ADULT_ROUTES: readonly string[] = [DIARY_ROUTE, '/pais', '/creditos'];
const WEB_ROUTES: readonly string[] = ['/showcase', '/privacy'];
const WORDLESS_ROUTES: readonly string[] = ['/', GATE_ROUTE];

@Component({
  imports: [
    ButtonComponent,
    GdprConsentModalComponent,
    HeaderComponent,
    StickerComponent,
    RouterModule,
  ],
  selector: 'papikapi-root',
  host: {
    '[class.papikapi-root--web]': 'webLayout()',
  },
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements AfterViewInit, OnDestroy {
  protected readonly i18n = inject(I18nService);
  protected readonly gdprConsent = inject(GdprConsentService);

  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly credits = inject(CreditsService);
  private readonly parentLock = inject(ParentLockService);
  private readonly headerHost = viewChild.required('headerHost', { read: ElementRef });
  private readonly resizes = this.createObserver();

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  protected readonly onDiary = computed(() =>
    ADULT_ROUTES.some((route) => this.url().startsWith(route))
  );

  protected readonly webLayout = computed(() =>
    WEB_ROUTES.some((route) => this.url().startsWith(route))
  );

  protected readonly onPrivacyRoute = computed(() => this.url().startsWith('/privacy'));

  protected readonly wordless = computed(() =>
    WORDLESS_ROUTES.includes(this.url().split('?')[0])
  );

  protected readonly profileText = computed(() =>
    this.i18n.translate(this.onDiary() ? 'profileToChild' : 'toParents')
  );

  protected readonly profileLabel = computed(() =>
    this.onDiary()
      ? this.profileText()
      : `${this.profileText()} - ${this.i18n.translate('profileToParent')}`
  );

  protected readonly languageCode = computed(() => this.i18n.currentLang().toUpperCase());

  protected readonly languageToggleLabel = computed(
    () => `${this.languageCode()} - ${this.i18n.translate('languageToggleLabel')}`
  );

  constructor() {
    effect(() => {
      this.wordless();
      this.publishHeaderHeight();
    });

    effect(() => {
      if (this.url().split('?')[0] === '/') {
        this.parentLock.lock();
      }
    });

    this.registerLifecycleLock();
    void this.gdprConsent.ensureInitialized();
    void this.credits.restorePendingPurchases();
  }

  ngAfterViewInit(): void {
    this.publishHeaderHeight();
    this.resizes?.observe(this.resolveShell());
  }

  ngOnDestroy(): void {
    this.resizes?.disconnect();
  }

  protected toggleProfile(): void {
    if (this.onDiary()) {
      this.parentLock.lock();
      void this.router.navigateByUrl('/');
      return;
    }
    void this.router.navigateByUrl(DIARY_ROUTE);
  }

  protected toggleLanguage(): void {
    this.i18n.toggleLanguage();
  }

  private registerLifecycleLock(): void {
    const onVisibilityChange = (): void => {
      if (this.document.hidden) {
        this.lockAndExitAdultArea();
      }
    };
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
    });

    if (!Capacitor.isNativePlatform()) return;

    const stateHandle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void this.credits.restorePendingPurchases();
      } else {
        this.lockAndExitAdultArea();
      }
    });
    const pauseHandle = CapacitorApp.addListener('pause', () => {
      this.lockAndExitAdultArea();
    });

    this.destroyRef.onDestroy(() => {
      void stateHandle.then((handle) => handle.remove());
      void pauseHandle.then((handle) => handle.remove());
    });
  }

  private lockAndExitAdultArea(): void {
    this.parentLock.lock();
    const currentUrl = this.url();
    if (ADULT_ROUTES.some((route) => currentUrl.startsWith(route))) {
      void this.router.navigate([GATE_ROUTE], {
        queryParams: { returnUrl: currentUrl },
      });
    }
  }

  private createObserver(): ResizeObserver | undefined {
    const view = this.document.defaultView;
    if (!view?.ResizeObserver) return undefined;
    return new view.ResizeObserver(() => this.publishHeaderHeight());
  }

  private resolveShell(): HTMLElement {
    const host = this.headerHost().nativeElement as HTMLElement;
    return host.querySelector<HTMLElement>(HEADER_SHELL_SELECTOR) ?? host;
  }

  private publishHeaderHeight(): void {
    const height = this.wordless() ? 0 : this.resolveShell().getBoundingClientRect().height;
    if (height > 0 || this.wordless()) {
      this.document.documentElement.style.setProperty(
        NAV_OFFSET_PROPERTY,
        `${Math.round(height)}px`
      );
    }
  }
}
