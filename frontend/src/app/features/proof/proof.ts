import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CryptoService } from '../../core/crypto.service';
import { ServerView, VaultItemPlain } from '../../core/models';
import { ApiService } from '../../core/api.service';
import { SessionService } from '../../core/session.service';
import { RevealText } from '../../shared/reveal-text';

/**
 * ETAPA 6 — A PROVA. Painel lado-a-lado: à ESQUERDA o que o servidor/banco vê
 * (blobs, auth_hash, protected_symmetric_key — sempre opaco); à DIREITA o mesmo
 * item, decifrado NO CLIENTE. O lado do servidor nunca muda ao desclassificar —
 * é o argumento central.
 */
@Component({
  selector: 'app-proof',
  standalone: true,
  imports: [RevealText, RouterLink],
  template: `
    <section class="page">
      <header class="page__head">
        <p class="eyebrow">A prova · dump vs. cofre</p>
        <h1>Os dois lados da fronteira</h1>
        <p class="page__lede text-muted">
          À esquerda, tudo que o servidor e o banco enxergam de você. À direita, o
          mesmo conteúdo decifrado aqui no cliente. Desclassifique: a coluna do
          cliente revela; a do servidor continua opaca — porque lá o plaintext
          nunca existiu.
        </p>
        <div class="page__actions">
          @if (!revealed()) {
            <button class="btn btn-primary" type="button" (click)="revealAll()" [disabled]="working() || !serverView()">
              {{ working() ? 'Decifrando no cliente…' : 'Desclassificar no cliente' }}
            </button>
          } @else {
            <button class="btn btn-ghost" type="button" (click)="relock()">Redigir tudo</button>
          }
          <span class="led" [class.is-open]="revealed()">
            {{ revealed() ? 'Cliente: declassificado' : 'Tudo redigido' }}
          </span>
        </div>
      </header>

      @if (loading()) {
        <p class="text-muted">Lendo a visão do servidor…</p>
      } @else if (error()) {
        <div class="panel err">
          <p class="field-error">{{ error() }}</p>
          <button class="btn btn-ghost" type="button" (click)="reload()">Tentar de novo</button>
        </div>
      } @else if (serverView(); as sv) {
        <div class="cols-legend">
          <span class="legend legend--server">Servidor / banco vê</span>
          <span class="legend legend--frontier eyebrow">fronteira zero-knowledge</span>
          <span class="legend legend--client">Você vê (no cliente)</span>
        </div>

        <!-- Registro da conta -->
        <div class="row">
          <div class="cell cell--server">
            <p class="eyebrow">usuarios · registro</p>
            <dl class="kv">
              <dt>email</dt><dd class="mono">{{ sv.user.email }}</dd>
              <dt>auth_hash</dt><dd class="mono trunc">{{ sv.user.auth_hash }}</dd>
              <dt>protected_symmetric_key</dt><dd class="mono trunc">{{ sv.user.protected_symmetric_key_hex }}</dd>
              <dt>kdf_salt</dt><dd class="mono">{{ sv.user.kdf_salt }}</dd>
            </dl>
          </div>
          <div class="cell cell--client">
            <p class="eyebrow">o que isto significa</p>
            <p class="note">
              Nada aqui é plaintext. <strong>auth_hash</strong> é Argon2id
              (one-way — não volta pra senha). <strong>protected_symmetric_key</strong>
              só abre com a master password, que nunca chegou ao servidor. Um dump
              completo do banco entrega exatamente isto: material inútil sem a senha.
            </p>
          </div>
        </div>

        <!-- Itens do cofre -->
        @for (item of sv.vault_items; track item.id) {
          <div class="row">
            <div class="cell cell--server">
              <p class="eyebrow">vault_items · id {{ item.id }} · {{ item.byte_length }} B</p>
              <code class="blob">{{ item.encrypted_blob_hex }}</code>
              <p class="eyebrow iv">iv {{ item.iv_hex }}</p>
            </div>
            <div class="cell cell--client">
              @if (revealed() && decrypted()[item.id]; as plain) {
                <div class="revealed">
                  <div class="row-title">
                    <h3>{{ plain.titulo }}</h3>
                    <span class="stamp">Decrypted · verified</span>
                  </div>
                  @if (plain.usuario) {
                    <p class="eyebrow">{{ plain.usuario }}</p>
                  }
                  <app-reveal [plain]="plain.senha" [cipher]="item.encrypted_blob" [revealed]="true" />
                </div>
              } @else {
                <code class="blob blob--muted">{{ item.encrypted_blob_hex }}</code>
                <p class="eyebrow iv">redigido · aguardando autorização do cliente</p>
              }
            </div>
          </div>
        }

        @if (sv.vault_items.length === 0) {
          <p class="text-muted">
            Nenhum item ainda. Adicione um no <a routerLink="/cofre">cofre</a> e volte aqui.
          </p>
        }

        <p class="page__foot text-muted">{{ sv.note }}</p>
      }
    </section>
  `,
  styles: [
    `
      .page {
        max-width: 1080px;
        margin: 0 auto;
        padding: var(--sp-8) var(--sp-5) 96px;
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      .page__lede {
        max-width: 68ch;
      }
      .page__actions {
        display: flex;
        align-items: center;
        gap: var(--sp-4);
        margin-top: var(--sp-3);
        flex-wrap: wrap;
      }
      .cols-legend {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: var(--sp-4);
      }
      .legend {
        font-family: var(--font-display);
        font-weight: 600;
        font-size: var(--fs-sm);
      }
      .legend--server {
        color: var(--silver-halide);
      }
      .legend--client {
        color: var(--hectograph);
        text-align: right;
      }
      .legend--frontier {
        color: var(--silver-halide);
        border: 1px dashed var(--rule-strong);
        border-radius: var(--r-pill);
        padding: 4px 12px;
        white-space: nowrap;
      }
      .row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--sp-4);
        align-items: stretch;
      }
      .cell {
        border-radius: var(--r-card);
        padding: var(--sp-4);
        box-shadow: var(--shadow-photostat);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        min-width: 0;
      }
      /* Lado do servidor: superfície escura, "dump" opaco */
      .cell--server {
        background: var(--ink);
        border: 1px solid #000;
      }
      .cell--server .eyebrow {
        color: #8a97a3;
      }
      .cell--server .blob,
      .cell--server .mono,
      .cell--server dd {
        color: #7f8b96;
      }
      .cell--client {
        background: var(--vellum);
        border: 1px solid var(--rule);
        border-left: 3px solid var(--hectograph);
      }
      .blob {
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.6;
        word-break: break-all;
        display: block;
        max-height: 5.2em;
        overflow: hidden;
        -webkit-mask-image: linear-gradient(#000 70%, transparent);
        mask-image: linear-gradient(#000 70%, transparent);
      }
      .blob--muted {
        color: var(--silver-halide);
      }
      .iv {
        margin: 0;
      }
      .kv {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 4px var(--sp-3);
        margin: 0;
        font-size: 12px;
      }
      .kv dt {
        color: #8a97a3;
        font-family: var(--font-mono);
        text-transform: uppercase;
        letter-spacing: 0.06em;
        font-size: 10px;
        align-self: center;
      }
      .kv dd {
        margin: 0;
        word-break: break-all;
      }
      .trunc {
        max-height: 3.2em;
        overflow: hidden;
        -webkit-mask-image: linear-gradient(#000 60%, transparent);
        mask-image: linear-gradient(#000 60%, transparent);
      }
      .note {
        font-size: var(--fs-sm);
        line-height: 1.6;
      }
      .revealed {
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
      }
      .row-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
      }
      .err {
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
      .page__foot {
        font-size: var(--fs-sm);
        border-top: 1px solid var(--rule);
        padding-top: var(--sp-4);
      }
      @media (max-width: 760px) {
        .row,
        .cols-legend {
          grid-template-columns: 1fr;
        }
        .legend--client {
          text-align: left;
        }
        .legend--frontier {
          justify-self: start;
        }
      }
    `,
  ],
})
export class Proof implements OnInit {
  private readonly api = inject(ApiService);
  private readonly crypto = inject(CryptoService);
  private readonly session = inject(SessionService);

  protected readonly serverView = signal<ServerView | null>(null);
  protected readonly decrypted = signal<Record<number, VaultItemPlain>>({});
  protected readonly revealed = signal(false);
  protected readonly loading = signal(false);
  protected readonly working = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  protected async reload(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.revealed.set(false);
    this.decrypted.set({});
    try {
      this.serverView.set(await this.api.serverView());
    } catch {
      this.error.set('Não foi possível ler a visão do servidor.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async revealAll(): Promise<void> {
    const sv = this.serverView();
    const key = this.session.symmetricKey();
    if (!sv || !key) return;
    this.working.set(true);
    try {
      const map: Record<number, VaultItemPlain> = {};
      for (const item of sv.vault_items) {
        map[item.id] = await this.crypto.decryptItem<VaultItemPlain>(
          item.encrypted_blob,
          item.iv,
          key,
        );
      }
      this.decrypted.set(map);
      this.revealed.set(true);
    } catch {
      this.error.set('Falha ao decifrar no cliente.');
    } finally {
      this.working.set(false);
    }
  }

  protected relock(): void {
    this.revealed.set(false);
    this.decrypted.set({});
  }
}
