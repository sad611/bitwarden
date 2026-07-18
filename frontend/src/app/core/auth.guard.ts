import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

/**
 * Protege as rotas do cofre. Sessão é só em memória: sem token (ou após refresh)
 * cai no login. `isUnlocked` implica `isAuthenticated` no nosso fluxo, mas
 * checamos ambos por clareza.
 */
export const authGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);

  if (session.isAuthenticated() && session.isUnlocked()) {
    return true;
  }
  return router.createUrlTree(['/entrar']);
};
