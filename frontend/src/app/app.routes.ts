import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'styleguide',
    loadComponent: () =>
      import('./features/styleguide/styleguide').then((m) => m.Styleguide),
  },
  // Rotas reais (entrar / cofre / prova) entram nas Etapas 4–6.
  { path: '', pathMatch: 'full', redirectTo: 'styleguide' },
  { path: '**', redirectTo: 'styleguide' },
];
