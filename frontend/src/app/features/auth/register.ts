import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../../core/auth.service';
import { AuthScaffold } from './auth-scaffold';
import { DerivingNotice } from './deriving-notice';
import { PasswordStrength } from './password-strength';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [AuthScaffold, PasswordStrength, DerivingNotice, RouterLink],
  template: `
    <app-auth-scaffold>
      <form class="panel registration sheet" (submit)="submit($event)" novalidate>
        <header class="sheet__head">
          <p class="eyebrow">Abertura de dossiê · nova conta</p>
          <h2>Criar seu cofre</h2>
        </header>

        <div class="field">
          <label for="reg-email">E-mail</label>
          <input
            id="reg-email"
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
            <label for="reg-pw">Senha mestra</label>
            <button type="button" class="linkbtn" (click)="showPw.set(!showPw())">
              {{ showPw() ? 'ocultar' : 'mostrar' }}
            </button>
          </div>
          <input
            id="reg-pw"
            class="input input-mono"
            [type]="showPw() ? 'text' : 'password'"
            autocomplete="new-password"
            [class.is-invalid]="attempted() && !passwordStrong()"
            [value]="password()"
            (input)="password.set($any($event.target).value)"
            [disabled]="deriving()"
            placeholder="uma frase longa e única"
          />
          <app-password-strength [value]="password()" (scoreChange)="score.set($event)" />
          @if (attempted() && !passwordStrong()) {
            <span class="field-error">Senha mestra fraca demais para continuar.</span>
          }
          <span class="field-hint">
            Não há recuperação: se esquecer a senha mestra, o cofre é irrecuperável
            — nem nós conseguimos abri-lo. É o preço do zero-knowledge.
          </span>
        </div>

        <div class="field">
          <label for="reg-confirm">Repita a senha mestra</label>
          <input
            id="reg-confirm"
            class="input input-mono"
            [type]="showPw() ? 'text' : 'password'"
            autocomplete="new-password"
            [class.is-invalid]="attempted() && !confirmMatches()"
            [value]="confirm()"
            (input)="confirm.set($any($event.target).value)"
            [disabled]="deriving()"
          />
          @if (attempted() && !confirmMatches()) {
            <span class="field-error">As senhas não conferem.</span>
          }
        </div>

        @if (error()) {
          <p class="field-error sheet__error" role="alert">{{ error() }}</p>
        }

        @if (deriving()) {
          <app-deriving-notice />
        }

        <button class="btn btn-primary btn-block" type="submit" [disabled]="deriving()">
          {{ deriving() ? 'Derivando e cifrando…' : 'Criar conta e cofre' }}
        </button>

        <p class="sheet__alt text-muted">
          Já tem uma conta? <a routerLink="/entrar">Destravar cofre</a>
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
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly score = signal(0);
  protected readonly showPw = signal(false);
  protected readonly attempted = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly deriving = this.auth.deriving;

  protected readonly emailValid = computed(() => EMAIL_RE.test(this.email().trim()));
  protected readonly passwordStrong = computed(
    () => this.password().length >= 8 && this.score() >= 2,
  );
  protected readonly confirmMatches = computed(
    () => this.confirm() === this.password() && this.confirm().length > 0,
  );
  protected readonly formValid = computed(
    () => this.emailValid() && this.passwordStrong() && this.confirmMatches(),
  );

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set(null);
    if (!this.formValid() || this.deriving()) return;

    try {
      await this.auth.register(this.email().trim(), this.password());
      await this.router.navigateByUrl('/cofre');
    } catch (e) {
      this.error.set(e instanceof AuthError ? e.message : 'Algo deu errado.');
    }
  }
}
