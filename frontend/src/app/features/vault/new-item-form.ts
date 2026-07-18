import { Component, computed, inject, output, signal } from '@angular/core';
import { randomBytes } from '../../core/encoding';
import { VaultItemPlain } from '../../core/models';
import { VaultService } from './vault.service';

const GEN_POOL =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_';

@Component({
  selector: 'app-new-item-form',
  standalone: true,
  template: `
    <form class="panel registration form" (submit)="submit($event)" novalidate>
      <header class="form__head">
        <p class="eyebrow">Novo item · será cifrado neste dispositivo</p>
        <h3>Adicionar ao cofre</h3>
      </header>

      <div class="form__grid">
        <div class="field">
          <label for="ni-titulo">Título</label>
          <input
            id="ni-titulo"
            class="input"
            [class.is-invalid]="attempted() && !titulo().trim()"
            [value]="titulo()"
            (input)="titulo.set($any($event.target).value)"
            placeholder="Ex.: E-mail principal"
          />
          @if (attempted() && !titulo().trim()) {
            <span class="field-error">Dê um título para achar o item depois.</span>
          }
        </div>

        <div class="field">
          <label for="ni-tipo">Tipo</label>
          <select
            id="ni-tipo"
            class="input"
            [value]="tipo()"
            (change)="tipo.set($any($event.target).value)"
          >
            <option value="login">Login</option>
            <option value="nota">Nota</option>
            <option value="cartao">Cartão</option>
            <option value="outro">Outro</option>
          </select>
        </div>

        <div class="field">
          <label for="ni-usuario">Usuário (opcional)</label>
          <input
            id="ni-usuario"
            class="input mono"
            [value]="usuario()"
            (input)="usuario.set($any($event.target).value)"
            placeholder="voce@exemplo.com"
          />
        </div>

        <div class="field">
          <div class="row spread">
            <label for="ni-senha">Senha</label>
            <div class="row gap-3">
              <button type="button" class="linkbtn" (click)="generate()">gerar</button>
              <button type="button" class="linkbtn" (click)="showPw.set(!showPw())">
                {{ showPw() ? 'ocultar' : 'mostrar' }}
              </button>
            </div>
          </div>
          <input
            id="ni-senha"
            class="input input-mono"
            [type]="showPw() ? 'text' : 'password'"
            [class.is-invalid]="attempted() && !senha()"
            [value]="senha()"
            (input)="senha.set($any($event.target).value)"
          />
          @if (attempted() && !senha()) {
            <span class="field-error">Informe ou gere uma senha.</span>
          }
        </div>

        <div class="field form__wide">
          <label for="ni-url">URL (opcional)</label>
          <input
            id="ni-url"
            class="input mono"
            [value]="url()"
            (input)="url.set($any($event.target).value)"
            placeholder="https://…"
          />
        </div>
      </div>

      @if (error()) {
        <p class="field-error" role="alert">{{ error() }}</p>
      }

      <div class="form__foot">
        <button class="btn btn-primary" type="submit" [disabled]="saving()">
          {{ saving() ? 'Cifrando e salvando…' : 'Cifrar e salvar' }}
        </button>
        <button class="btn btn-ghost" type="button" (click)="cancel.emit()" [disabled]="saving()">
          Cancelar
        </button>
      </div>
    </form>
  `,
  styles: [
    `
      .form {
        padding: var(--sp-5);
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .form__head h3 {
        margin-top: var(--sp-1);
      }
      .form__grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--sp-4);
      }
      .form__wide {
        grid-column: 1 / -1;
      }
      .form__foot {
        display: flex;
        gap: var(--sp-3);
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
      @media (max-width: 560px) {
        .form__grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class NewItemForm {
  private readonly vault = inject(VaultService);

  readonly added = output<void>();
  readonly cancel = output<void>();

  protected readonly titulo = signal('');
  protected readonly usuario = signal('');
  protected readonly senha = signal('');
  protected readonly url = signal('');
  protected readonly tipo = signal('login');
  protected readonly showPw = signal(false);
  protected readonly attempted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly valid = computed(
    () => this.titulo().trim().length > 0 && this.senha().length > 0,
  );

  protected generate(): void {
    const bytes = randomBytes(20);
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += GEN_POOL[bytes[i] % GEN_POOL.length];
    }
    this.senha.set(out);
    this.showPw.set(true);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set(null);
    if (!this.valid() || this.saving()) return;

    const plain: VaultItemPlain = { titulo: this.titulo().trim(), senha: this.senha() };
    if (this.usuario().trim()) plain.usuario = this.usuario().trim();
    if (this.url().trim()) plain.url = this.url().trim();

    this.saving.set(true);
    try {
      await this.vault.addItem(plain, this.tipo());
      this.added.emit();
    } catch {
      this.error.set('Não foi possível salvar. Verifique a conexão e tente de novo.');
    } finally {
      this.saving.set(false);
    }
  }
}
