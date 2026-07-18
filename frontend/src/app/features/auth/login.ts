import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../../core/auth.service';
import { AuthScaffold } from './auth-scaffold';
import { DerivingNotice } from './deriving-notice';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AuthScaffold, DerivingNotice, RouterLink],
  template: `
    <app-auth-scaffold>
      <form class="panel registration sheet" (submit)="submit($event)" novalidate>
        <header class="sheet__head">
          <p class="eyebrow">Acesso · desclassificar cofre</p>
          <h2>Destravar seu cofre</h2>
        </header>

        <div class="field">
          <label for="log-email">E-mail</label>
          <input
            id="log-email"
            class="input"
            type="email"
            autocomplete="username"
            [class.is-invalid]="attempted() && !emailValid()"
            [value]="email()"
            (input)="email.set($any($event.target).value)"
            [disabled]="deriving()"
            placeholder="voce@exemplo.com"
          />
          @if (attempted() && !emailValid()) {
            <span class="field-error">Informe um e-mail válido.</span>
          }
        </div>

        <div class="field">
          <div class="row spread">
            <label for="log-pw">Senha mestra</label>
            <button type="button" class="linkbtn" (click)="showPw.set(!showPw())">
              {{ showPw() ? 'ocultar' : 'mostrar' }}
            </button>
          </div>
          <input
            id="log-pw"
            class="input input-mono"
            [type]="showPw() ? 'text' : 'password'"
            autocomplete="current-password"
            [class.is-invalid]="attempted() && !password()"
            [value]="password()"
            (input)="password.set($any($event.target).value)"
            [disabled]="deriving()"
          />
        </div>

        @if (error()) {
          <p class="field-error sheet__error" role="alert">{{ error() }}</p>
        }

        @if (deriving()) {
          <app-deriving-notice />
        }

        <button class="btn btn-primary btn-block" type="submit" [disabled]="deriving()">
          {{ deriving() ? 'Derivando e destravando…' : 'Destravar cofre' }}
        </button>

        <p class="sheet__alt text-muted">
          Ainda não tem cofre? <a routerLink="/criar-conta">Criar conta</a>
        </p>
      </form>
    </app-auth-scaffold>
  `,
  styles: [
    `
      .sheet {
        width: 100%;
        max-width: 420px;
        padding: var(--sp-6);
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      .sheet__head h2 {
        margin-top: var(--sp-2);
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
        padding: 2px;
      }
      .sheet__error {
        margin: 0;
      }
      .sheet__alt {
        font-size: var(--fs-sm);
        text-align: center;
        margin: 0;
      }
    `,
  ],
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly showPw = signal(false);
  protected readonly attempted = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly deriving = this.auth.deriving;

  protected readonly emailValid = computed(() => EMAIL_RE.test(this.email().trim()));

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set(null);
    if (!this.emailValid() || !this.password() || this.deriving()) return;

    try {
      await this.auth.login(this.email().trim(), this.password());
      await this.router.navigateByUrl('/cofre');
    } catch (e) {
      this.error.set(e instanceof AuthError ? e.message : 'Algo deu errado.');
    }
  }
}
