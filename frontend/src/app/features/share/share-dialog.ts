import { Component, computed, inject, input, output, signal } from '@angular/core';
import { VaultItemPlain } from '../../core/models';
import { RecipientInfo, ShareService } from './share.service';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

@Component({
  selector: 'app-share-dialog',
  standalone: true,
  template: `
    <div class="ov" (click)="close.emit()">
      <div class="dialog panel registration" (click)="$event.stopPropagation()">
        <header class="dialog__head">
          <p class="eyebrow">Compartilhar item</p>
          <h3>{{ itemTitle() }}</h3>
        </header>

        @if (status() !== 'done') {
          <div class="field">
            <label for="sh-email">E-mail do destinatário</label>
            <input
              id="sh-email"
              class="input"
              type="email"
              [value]="email()"
              (input)="onEmail($any($event.target).value)"
              [disabled]="status() === 'sending'"
              placeholder="colega@exemplo.com"
            />
          </div>

          @if (status() === 'found' && recipient(); as r) {
            <div class="fp">
              <p class="eyebrow">Fingerprint das chaves de {{ r.keys.email }}</p>
              <code class="fp__hex">{{ fingerprintGrouped() }}</code>
              <p class="fp__hint text-muted">
                Confira este código com o destinatário por outro canal (pessoalmente,
                ligação). Confirmar chaves erradas deixa o servidor interceptar.
              </p>
              <label class="fp__check">
                <input type="checkbox" [checked]="confirmed()" (change)="confirmed.set($any($event.target).checked)" />
                Confirmei o fingerprint com o destinatário.
              </label>
            </div>
          }

          @if (error()) {
            <p class="field-error" role="alert">{{ error() }}</p>
          }

          <div class="dialog__foot">
            @if (status() === 'found') {
              <button class="btn btn-primary" type="button" [disabled]="!confirmed()" (click)="send()">
                Cifrar e compartilhar
              </button>
            } @else {
              <button
                class="btn btn-primary"
                type="button"
                [disabled]="!emailValid() || status() === 'looking'"
                (click)="lookup()"
              >
                {{ status() === 'looking' ? 'Buscando…' : 'Buscar destinatário' }}
              </button>
            }
            <button class="btn btn-ghost" type="button" (click)="close.emit()">Cancelar</button>
          </div>
        } @else {
          <div class="done">
            <span class="stamp">Enviado · cifrado</span>
            <p>
              O item foi cifrado para <strong>{{ recipient()?.keys?.email }}</strong> e assinado.
              O servidor só guardou o blob — não consegue lê-lo.
            </p>
            <button class="btn btn-primary" type="button" (click)="close.emit()">Fechar</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .ov {
        position: fixed;
        inset: 0;
        background: rgba(19, 23, 29, 0.55);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--sp-4);
        z-index: 50;
      }
      .dialog {
        width: 100%;
        max-width: 460px;
        padding: var(--sp-6);
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .dialog__head h3 {
        margin-top: var(--sp-1);
      }
      .fp {
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        padding: var(--sp-4);
        border: 1px solid var(--rule);
        border-radius: var(--r-input);
        background: var(--photostat);
      }
      .fp__hex {
        font-family: var(--font-mono);
        font-size: 13px;
        line-height: 1.7;
        word-break: break-all;
        color: var(--ink);
      }
      .fp__hint {
        font-size: var(--fs-sm);
        margin: 0;
      }
      .fp__check {
        display: flex;
        gap: var(--sp-2);
        align-items: flex-start;
        font-size: var(--fs-sm);
        cursor: pointer;
      }
      .dialog__foot {
        display: flex;
        gap: var(--sp-3);
      }
      .done {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
      .done p {
        font-size: var(--fs-sm);
      }
    `,
  ],
})
export class ShareDialog {
  private readonly shares = inject(ShareService);

  readonly plain = input.required<VaultItemPlain>();
  readonly itemTitle = input<string>('');
  readonly close = output<void>();

  protected readonly email = signal('');
  protected readonly recipient = signal<RecipientInfo | null>(null);
  protected readonly confirmed = signal(false);
  protected readonly status = signal<'idle' | 'looking' | 'found' | 'sending' | 'done'>('idle');
  protected readonly error = signal<string | null>(null);

  protected readonly emailValid = computed(() => EMAIL_RE.test(this.email().trim()));
  protected readonly fingerprintGrouped = computed(() => {
    const fp = this.recipient()?.fingerprint ?? '';
    return (fp.match(/.{1,4}/g) ?? []).join(' ');
  });

  protected onEmail(v: string): void {
    this.email.set(v);
    if (this.status() === 'found') {
      this.status.set('idle');
      this.recipient.set(null);
      this.confirmed.set(false);
    }
  }

  protected async lookup(): Promise<void> {
    this.error.set(null);
    this.status.set('looking');
    try {
      const info = await this.shares.lookupRecipient(this.email());
      this.recipient.set(info);
      this.status.set('found');
    } catch {
      this.status.set('idle');
      this.error.set('Nenhum usuário com este e-mail. Ele precisa ter uma conta.');
    }
  }

  protected async send(): Promise<void> {
    const r = this.recipient();
    if (!r || !this.confirmed()) return;
    this.error.set(null);
    this.status.set('sending');
    try {
      await this.shares.shareItem(r.keys, this.plain());
      this.status.set('done');
    } catch {
      this.status.set('found');
      this.error.set('Não foi possível compartilhar. Tente de novo.');
    }
  }
}
