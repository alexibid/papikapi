import { Route } from '@angular/router';
import { parentAreaGuard } from '@application/guards/parent-area.guard';

export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'showcase',
    loadComponent: () => import('./pages/showcase/showcase.page').then((m) => m.ShowcasePage),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./pages/privacy/privacy.page').then((m) => m.PrivacyPage),
  },
  {
    path: 'molde',
    loadComponent: () => import('./pages/sheet/sheet.page').then((m) => m.SheetPage),
  },
  {
    path: 'adultos',
    loadComponent: () => import('./pages/gate/gate.page').then((m) => m.GatePage),
  },
  {
    path: 'onboarding',
    loadComponent: () =>
      import('./pages/onboarding/onboarding.page').then((m) => m.OnboardingPage),
  },
  {
    path: 'pais',
    canActivate: [parentAreaGuard],
    loadComponent: () =>
      import('./pages/backoffice/backoffice.page').then((m) => m.BackofficePage),
  },
  {
    path: 'diario',
    canActivate: [parentAreaGuard],
    loadComponent: () => import('./pages/diary/diary.page').then((m) => m.DiaryPage),
  },
  {
    path: 'creditos',
    canActivate: [parentAreaGuard],
    loadComponent: () => import('./pages/credits/credits.page').then((m) => m.CreditStorePage),
  },
];
