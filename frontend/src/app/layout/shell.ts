import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { SessionService } from '../core/session.service';

/**
 * Layout autenticado: trilho-instrumento fixo (marca + nav + leituras de status/
 * KDF em mono) + coluna de conteúdo. No mobile o trilho vira topo.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="rail">
        <div class="rail__top">
          <div class="rail__brand">
            <span class="rail__mark mono">§</span>
            <span class="rail__word">COFRE</span>
          </div>

          <nav class="rail__nav" aria-label="Navegação principal">
            <a routerLink="/cofre" routerLinkActive="is-active" class="rail__link">
              Cofre
            </a>
            <a routerLink="/compartilhados" routerLinkActive="is-active" class="rail__link">
              Compartilhados
            </a>
            <a routerLink="/prova" routerLinkActive="is-active" class="rail__link">
              A prova
            </a>
          </nav>
        </div>

        <div class="rail__status">
          <span class="led" [class.is-open]="session.isUnlocked()">
            {{ session.isUnlocked() ? 'Sessão declassificada' : 'Redigido' }}
          </span>
          <dl class="rail__readout">
            <div>
              <dt class="eyebrow">Conta</dt>
              <dd class="mono">{{ session.email() }}</dd>
            </div>
            <div>
              <dt class="eyebrow">KDF</dt>
              <dd class="mono">Argon2id · 64 MiB · t=3 · p=4</dd>
            </div>
            <div>
              <dt class="eyebrow">Chave de sessão</dt>
              <dd class="mono">AES-256-GCM · em memória</dd>
            </div>
          </dl>
          <button class="btn btn-ghost rail__logout" type="button" (click)="logout()">
            Encerrar sessão
          </button>
        </div>
      </aside>

      <main class="shell__content">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [
    `
      .shell {
        min-height: 100vh;
        display: grid;
        grid-template-columns: var(--rail-w) 1fr;
      }
      .rail {
        background: var(--vellum);
        border-right: 1px solid var(--rule);
        box-shadow: var(--shadow-photostat);
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: var(--sp-6);
        position: sticky;
        top: 0;
        height: 100vh;
      }
      .rail__brand {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        margin-bottom: var(--sp-6);
      }
      .rail__mark {
        width: 32px;
        height: 32px;
        display: grid;
        place-items: center;
        border: 1px solid var(--rule-strong);
        border-radius: var(--r-mark);
        font-size: 17px;
      }
      .rail__word {
        font-family: var(--font-display);
        font-weight: 700;
        letter-spacing: 0.22em;
        font-size: 13px;
      }
      .rail__nav {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .rail__link {
        color: var(--ink);
        border-bottom: 0;
        padding: 10px 12px;
        border-radius: var(--r-input);
        font-weight: 600;
        font-size: var(--fs-sm);
      }
      .rail__link:hover {
        background: rgba(76, 85, 94, 0.08);
      }
      .rail__link.is-active {
        background: var(--hectograph-wash);
        color: var(--hectograph);
      }
      .rail__status {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .rail__readout {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        margin: 0;
      }
      .rail__readout dt {
        margin-bottom: 2px;
      }
      .rail__readout dd {
        margin: 0;
        font-size: 12px;
        color: var(--ink);
        word-break: break-all;
      }
      .rail__logout {
        width: 100%;
      }
      .shell__content {
        min-width: 0;
      }
      @media (max-width: 760px) {
        .shell {
          grid-template-columns: 1fr;
        }
        .rail {
          position: static;
          height: auto;
          flex-direction: row;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--sp-4);
        }
        .rail__brand {
          margin-bottom: 0;
        }
        .rail__readout {
          display: none;
        }
        .rail__status {
          flex-direction: row;
          align-items: center;
          gap: var(--sp-4);
        }
      }
    `,
  ],
})
export class Shell {
  protected readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/entrar');
  }
}
