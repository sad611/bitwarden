import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { fromBase64, toHex } from '../../core/encoding';
import { RevealText } from '../../shared/reveal-text';
import { ShareDialog } from '../share/share-dialog';
import { VaultEntry, VaultService } from './vault.service';

const TIPO_LABEL: Record<string, string> = {
  login: 'login',
  nota: 'nota',
  cartao: 'cartão',
  outro: 'outro',
};

// Mitigação de clipboard: segundos até limpar automaticamente a senha copiada.
// (Configurável — ver red-team/02-clipboard.md.)
const CLIPBOARD_CLEAR_SECONDS = 15;

@Component({
  selector: 'app-vault-item-card',
  standalone: true,
  imports: [RevealText, ShareDialog],
  template: `
    @let e = entry();
    <article class="card" [class.is-open]="e.revealed()">
      <header class="card__head">
        <div class="card__id">
          <span class="chip">{{ tipoLabel() }}</span>
          <span class="eyebrow">{{ createdAt() }}</span>
        </div>
        @if (e.revealed()) {
          <span class="stamp">Decrypted · verified</span>
        } @else {
          <span class="led">Redigido</span>
        }
      </header>

      <div class="card__title">
        @if (e.revealed()) {
          <h3>{{ e.plain()?.titulo }}</h3>
          @if (e.plain()?.usuario) {
            <span class="card__user mono">{{ e.plain()?.usuario }}</span>
          }
        } @else {
          <span class="redaction" aria-hidden="true"></span>
          <span class="visually-hidden">Título redigido</span>
        }
      </div>

      <app-reveal
        class="card__secret"
        [plain]="e.plain()?.senha ?? ''"
        [cipher]="e.dto.encrypted_blob"
        [revealed]="e.revealed()"
        [eyebrow]="cryptoReadout()"
      />

      @if (e.revealed() && e.plain()?.url) {
        <a class="card__url mono" [href]="e.plain()?.url" target="_blank" rel="noreferrer">
          {{ e.plain()?.url }}
        </a>
      }
      @if (e.revealed() && e.plain()?.nota) {
        <p class="card__nota">{{ e.plain()?.nota }}</p>
      }

      <footer class="card__foot">
        @if (e.revealed()) {
          <button class="btn btn-ghost" type="button" (click)="copy()" [disabled]="copied()">
            {{ copied() ? 'Copiado ✓' : 'Copiar senha' }}
          </button>
          <button class="btn btn-ghost" type="button" (click)="sharing.set(true)">
            Compartilhar
          </button>
          <button class="btn btn-ghost" type="button" (click)="vault.relock(e)">
            Redigir
          </button>
        } @else {
          <button
            class="btn btn-primary"
            type="button"
            (click)="reveal()"
            [disabled]="e.working()"
          >
            {{ e.working() ? 'Decifrando…' : 'Desclassificar' }}
          </button>
        }
      </footer>

      @if (error()) {
        <p class="field-error" role="alert">{{ error() }}</p>
      }
      @if (copied()) {
        <p class="card__copyhint text-muted">
          Copiada. Será apagada da área de transferência em {{ clearSeconds }}s.
        </p>
      } @else if (wiped()) {
        <p class="card__copyhint text-muted">Área de transferência limpa.</p>
      }
    </article>

    @if (sharing() && e.plain(); as p) {
      <app-share-dialog [plain]="p" [itemTitle]="p.titulo" (close)="sharing.set(false)" />
    }
  `,
  styles: [
    `
      .card {
        background: var(--vellum);
        border: 1px solid var(--rule);
        border-left: 3px solid transparent;
        border-radius: var(--r-card);
        box-shadow: var(--shadow-photostat);
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        transition:
          border-left-color 0.35s ease,
          background 0.35s ease;
      }
      .card.is-open {
        border-left-color: var(--hectograph);
        background: linear-gradient(90deg, var(--hectograph-wash), var(--vellum) 55%);
      }
      .card__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
      }
      .card__id {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .card__title {
        min-height: 28px;
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        flex-wrap: wrap;
      }
      .card__title h3 {
        font-size: var(--fs-h3);
      }
      .card__user {
        font-size: var(--fs-sm);
        color: var(--silver-halide);
      }
      .redaction {
        display: inline-block;
        width: 46%;
        height: 20px;
        background: var(--ink);
        border-radius: var(--r-mark);
        box-shadow: inset 0 1px 0 rgba(0, 0, 0, 0.35);
      }
      .card__secret {
        display: block;
      }
      .card__url {
        font-size: var(--fs-sm);
      }
      .card__nota {
        font-size: var(--fs-sm);
        color: var(--ink);
      }
      .card__foot {
        display: flex;
        gap: var(--sp-3);
        flex-wrap: wrap;
        margin-top: var(--sp-1);
      }
      .card__copyhint {
        font-size: var(--fs-sm);
        margin: 0;
      }
    `,
  ],
})
export class VaultItemCard {
  protected readonly vault = inject(VaultService);
  readonly entry = input.required<VaultEntry>();

  protected readonly copied = signal(false);
  protected readonly wiped = signal(false);
  protected readonly sharing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly clearSeconds = CLIPBOARD_CLEAR_SECONDS;
  private copyResetTimer?: ReturnType<typeof setTimeout>;
  private clipboardClearTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.copyResetTimer);
      clearTimeout(this.clipboardClearTimer);
    });
  }

  protected readonly tipoLabel = computed(
    () => TIPO_LABEL[this.entry().dto.tipo] ?? this.entry().dto.tipo,
  );

  protected readonly createdAt = computed(() => {
    const d = new Date(this.entry().dto.created_at);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  });

  protected readonly cryptoReadout = computed(() => {
    const dto = this.entry().dto;
    const ivHex = toHex(fromBase64(dto.iv)).slice(0, 12);
    const bytes = fromBase64(dto.encrypted_blob).length;
    return `AES-256-GCM · IV ${ivHex}… · ${bytes} B`;
  });

  protected async reveal(): Promise<void> {
    this.error.set(null);
    try {
      await this.vault.reveal(this.entry());
    } catch {
      this.error.set('Não foi possível decifrar este item.');
    }
  }

  protected async copy(): Promise<void> {
    const senha = this.entry().plain()?.senha;
    if (!senha) return;
    try {
      await navigator.clipboard.writeText(senha);
    } catch {
      this.error.set('Seu navegador bloqueou o acesso à área de transferência.');
      return;
    }
    this.copied.set(true);
    this.wiped.set(false);
    clearTimeout(this.copyResetTimer);
    clearTimeout(this.clipboardClearTimer);
    this.copyResetTimer = setTimeout(() => this.copied.set(false), 2500);
    // Mitigação: limpa o clipboard após N segundos, para a senha não ficar
    // parada lá (defende contra leitura tardia / histórico de clipboard).
    this.clipboardClearTimer = setTimeout(
      () => this.clearClipboard(),
      CLIPBOARD_CLEAR_SECONDS * 1000,
    );
  }

  private async clearClipboard(): Promise<void> {
    try {
      await navigator.clipboard.writeText('');
    } catch {
      /* sem permissão para limpar — ignora */
    }
    this.copied.set(false);
    this.wiped.set(true);
    setTimeout(() => this.wiped.set(false), 4000);
  }
}
