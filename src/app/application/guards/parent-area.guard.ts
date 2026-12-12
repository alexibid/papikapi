import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ParentLockService } from '@application/services/parent-lock.service';

export const parentAreaGuard: CanActivateFn = async (_route, state) => {
  const lock = inject(ParentLockService);
  const router = inject(Router);
  await lock.ensureInitialized();
  if (lock.unlocked()) return true;
  return router.createUrlTree(['/adultos'], {
    queryParams: { returnUrl: state.url },
  });
};
