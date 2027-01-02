import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) {
    return true;
  }
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

const checkAdminAccess = (url: string) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isLoggedIn() && auth.isAdmin()) {
    return true;
  }
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: url, reason: 'admin_required' },
  });
};

export const adminGuard: CanActivateFn = (_route, state) => checkAdminAccess(state.url);

export const adminChildGuard: CanActivateChildFn = (_route, state) => checkAdminAccess(state.url);
