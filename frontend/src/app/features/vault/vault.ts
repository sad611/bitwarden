import { Component, inject, OnInit, signal } from '@angular/core';
import { SessionService } from '../../core/session.service';
import { NewItemForm } from './new-item-form';
import { VaultItemCard } from './vault-item-card';
import { VaultService } from './vault.service';

/**
 * Tela do cofre (Etapa 5). Lista de itens, cada um cifrado por padrão; o momento
 * cifrado→decifrado (RevealText) é o elemento-assinatura. Form de novo item cifra
 * no cliente antes de subir.
 */
@Component({
  selector: 'app-vault',
  standalone: true,
  imports: [VaultItemCard, NewItemForm],
  template: `
    <section class="page">
      <header class="page__head">
        <div>
          <p class="eyebrow">Cofre · {{ session.email() }}</p>
          <h1>Seu cofre</h1>
        </div>
        @if (!showForm()) {
          <button class="btn btn-primary" type="button" (click)="showForm.set(true)">
            Adicionar item
          </button>
        }
      </header>

      @if (showForm()) {
        <app-new-item-form (added)="onAdded()" (cancel)="showForm.set(false)" />
      }

      @if (vault.loading()) {
        <p class="page__note text-muted">Carregando o cofre…</p>
      } @else if (vault.error()) {
        <div class="panel page__error">
          <p class="field-error">{{ vault.error() }}</p>
          <button class="btn btn-ghost" type="button" (click)="vault.load()">Tentar de novo</button>
        </div>
      } @else if (vault.entries().length === 0 && !showForm()) {
        <div class="panel registration empty">
          <span class="led">Cofre vazio</span>
          <h3>Seu cofre está vazio.</h3>
          <p class="text-muted empty__lede">
            Adicione seu primeiro item — ele será cifrado neste dispositivo antes de
            sair daqui. O servidor só verá o blob.
          </p>
          <button class="btn btn-primary" type="button" (click)="showForm.set(true)">
            Adicionar primeiro item
          </button>
        </div>
      } @else if (vault.entries().length > 0) {
        <p class="page__hint eyebrow">
          {{ vault.entries().length }} item(ns) · cada um cifrado · clique em
          desclassificar para revelar
        </p>
        <div class="list">
          @for (entry of vault.entries(); track entry.dto.id) {
            <app-vault-item-card [entry]="entry" />
          }
        </div>
      }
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
        gap: var(--sp-5);
      }
      .page__head {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--sp-4);
      }
      .page__hint {
        margin: 0;
      }
      .page__note {
        margin: 0;
      }
      .page__error {
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
      .empty {
        padding: var(--sp-7);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
      .empty__lede {
        max-width: 46ch;
      }
      .list {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
    `,
  ],
})
export class Vault implements OnInit {
  protected readonly session = inject(SessionService);
  protected readonly vault = inject(VaultService);
  protected readonly showForm = signal(false);

  ngOnInit(): void {
    this.vault.load();
  }

  protected onAdded(): void {
    this.showForm.set(false);
  }
}
