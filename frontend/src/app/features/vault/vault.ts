import { Component, inject } from '@angular/core';
import { SessionService } from '../../core/session.service';

/**
 * Placeholder da Etapa 4 — confirma que o cofre destravou. A lista de itens, o
 * formulário e o elemento-assinatura cifrado→decifrado entram na Etapa 5.
 */
@Component({
  selector: 'app-vault',
  standalone: true,
  template: `
    <section class="page">
      <header class="page__head">
        <p class="eyebrow">Cofre · {{ session.email() }}</p>
        <h1>Seu cofre</h1>
      </header>

      <div class="panel registration empty">
        <span class="led is-open">Sessão declassificada</span>
        <h3>Seu cofre está vazio.</h3>
        <p class="text-muted">
          A lista de itens e o momento cifrado→decifrado chegam na próxima etapa.
          A chave de sessão já está em memória, pronta para cifrar.
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      .page {
        max-width: var(--content-max);
        margin: 0 auto;
        padding: var(--sp-8) var(--sp-5) 96px;
        display: flex;
        flex-direction: column;
        gap: var(--sp-6);
      }
      .empty {
        padding: var(--sp-7);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
    `,
  ],
})
export class Vault {
  protected readonly session = inject(SessionService);
}
