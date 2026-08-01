import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'entrar',
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'criar-conta',
    loadComponent: () =>
      import('./features/auth/register').then((m) => m.Register),
  },
  {
    path: 'styleguide',
    loadComponent: () =>
      import('./features/styleguide/styleguide').then((m) => m.Styleguide),
  },
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      {
        path: 'cofre',
        loadComponent: () => import('./features/vault/vault').then((m) => m.Vault),
      },
      {
        path: 'compartilhados',
        loadComponent: () =>
          import('./features/share/shared-with-me').then((m) => m.SharedWithMe),
      },
      {
        path: 'prova',
        loadComponent: () => import('./features/proof/proof').then((m) => m.Proof),
      },
      { path: '', pathMatch: 'full', redirectTo: 'cofre' },
    ],
  },
  { path: '**', redirectTo: '' },
];
