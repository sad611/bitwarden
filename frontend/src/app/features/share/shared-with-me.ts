import { Component, inject, OnInit, signal } from '@angular/core';
import { IncomingShareView, ShareService } from './share.service';

@Component({
  selector: 'app-shared-with-me',
  standalone: true,
  template: `
    <section class="page">
      <header class="page__head">
        <p class="eyebrow">Compartilhados comigo</p>
        <h1>Itens recebidos</h1>
        <p class="page__lede text-muted">
          Cada item foi cifrado para você e assinado por quem enviou. Verificamos a
          assinatura aqui no cliente antes de mostrar.
        </p>
      </header>

      @if (loading()) {
        <p class="text-muted">Carregando e verificando…</p>
      } @else if (error()) {
        <div class="panel err">
          <p class="field-error">{{ error() }}</p>
          <button class="btn btn-ghost" type="button" (click)="load()">Tentar de novo</button>
        </div>
      } @else if (views().length === 0) {
        <div class="panel registration empty">
          <span class="led">Nada por aqui</span>
          <h3>Nenhum item compartilhado com você.</h3>
          <p class="text-muted">Quando alguém compartilhar um item, ele aparece aqui.</p>
        </div>
      } @else {
        <div class="list">
          @for (v of views(); track v.id) {
            <article class="card" [class.is-bad]="!v.verified">
              <header class="card__head">
                <div class="stack gap-2">
                  <span class="eyebrow">de {{ v.fromEmail }}</span>
                  @if (v.verified) {
                    <span class="stamp">Assinatura verificada</span>
                  } @else {
                    <span class="badbadge">Assinatura inválida — pode ser forjado</span>
                  }
                </div>
              </header>

              @if (v.plain) {
                <h3>{{ v.plain.titulo }}</h3>
                @if (v.plain.usuario) {
                  <p class="eyebrow">{{ v.plain.usuario }}</p>
                }
                <div class="secret">
                  <code class="mono">{{ shown().has(v.id) ? v.plain.senha : '••••••••••••' }}</code>
                  <button class="linkbtn" type="button" (click)="toggle(v.id)">
                    {{ shown().has(v.id) ? 'ocultar' : 'mostrar' }}
                  </button>
                </div>
              } @else {
                <p class="field-error">{{ v.error }}</p>
              }

              <details class="fp">
                <summary class="eyebrow">Fingerprint de quem enviou</summary>
                <code class="fp__hex">{{ grouped(v.fingerprint) }}</code>
                <p class="fp__hint text-muted">
                  Confira com o remetente por outro canal antes de confiar.
                </p>
              </details>

              <footer class="card__foot">
                <button
                  class="btn btn-primary"
                  type="button"
                  [disabled]="!v.plain || busy().has(v.id)"
                  (click)="accept(v)"
                >
                  Aceitar no meu cofre
                </button>
                <button
                  class="btn btn-ghost"
                  type="button"
                  [disabled]="busy().has(v.id)"
                  (click)="reject(v)"
                >
                  Recusar
                </button>
              </footer>
            </article>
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
      .page__lede {
        max-width: 60ch;
      }
      .list {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .card {
        background: var(--vellum);
        border: 1px solid var(--rule);
        border-left: 3px solid var(--hectograph);
        border-radius: var(--r-card);
        box-shadow: var(--shadow-photostat);
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
      }
      .card.is-bad {
        border-left-color: var(--danger);
      }
      .badbadge {
        display: inline-flex;
        align-items: center;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--danger);
        border: 1px solid var(--danger);
        border-radius: var(--r-pill);
        padding: 3px 10px;
        width: fit-content;
      }
      .secret {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .secret code {
        font-size: var(--fs-mono);
        color: var(--ink);
      }
      .fp {
        border-top: 1px solid var(--rule);
        padding-top: var(--sp-2);
      }
      .fp summary {
        cursor: pointer;
      }
      .fp__hex {
        display: block;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.7;
        word-break: break-all;
        margin-top: var(--sp-2);
      }
      .fp__hint {
        font-size: var(--fs-sm);
        margin: var(--sp-1) 0 0;
      }
      .card__foot {
        display: flex;
        gap: var(--sp-3);
        flex-wrap: wrap;
      }
      .linkbtn {
        background: none;
        border: 0;
        color: var(--hectograph);
        font-size: var(--fs-eyebrow);
        font-family: var(--font-mono);
        text-transform: uppercase;
        letter-spacing: 0.08em;
        cursor: pointer;
      }
      .err,
      .empty {
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        align-items: flex-start;
      }
    `,
  ],
})
export class SharedWithMe implements OnInit {
  private readonly shares = inject(ShareService);

  protected readonly views = signal<IncomingShareView[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly shown = signal(new Set<number>());
  protected readonly busy = signal(new Set<number>());

  ngOnInit(): void {
    this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.views.set(await this.shares.listIncoming());
    } catch {
      this.error.set('Não foi possível carregar os compartilhamentos.');
    } finally {
      this.loading.set(false);
    }
  }

  protected toggle(id: number): void {
    const next = new Set(this.shown());
    next.has(id) ? next.delete(id) : next.add(id);
    this.shown.set(next);
  }

  protected grouped(fp: string): string {
    return (fp.match(/.{1,4}/g) ?? []).join(' ');
  }

  protected async accept(v: IncomingShareView): Promise<void> {
    await this.act(v, () => this.shares.accept(v));
  }

  protected async reject(v: IncomingShareView): Promise<void> {
    await this.act(v, () => this.shares.reject(v));
  }

  private async act(v: IncomingShareView, fn: () => Promise<void>): Promise<void> {
    this.busy.update((s) => new Set(s).add(v.id));
    try {
      await fn();
      this.views.update((list) => list.filter((x) => x.id !== v.id));
    } catch {
      this.error.set('A ação falhou. Tente de novo.');
    } finally {
      this.busy.update((s) => {
        const n = new Set(s);
        n.delete(v.id);
        return n;
      });
    }
  }
}
