import { Component, computed, effect, input, output } from '@angular/core';
import zxcvbn from 'zxcvbn';

const LABELS = [
  'Frágil — quebrável quase na hora',
  'Fraca',
  'Razoável',
  'Forte',
  'Muito forte',
];

/**
 * Medidor de força da master password em tempo real (zxcvbn). Disciplinado:
 * sem arco-íris — tinta para neutro, violeta para "forte" (autorizado), vermelho
 * só para fraca demais. O sinal real é a estimativa de tentativas para adivinhar.
 */
@Component({
  selector: 'app-password-strength',
  standalone: true,
  template: `
    @if (value()) {
      <div class="ps" role="status" aria-live="polite">
        <div class="ps__bars" [attr.data-score]="score()">
          @for (i of slots; track i) {
            <span class="ps__bar" [class.is-on]="i <= score()"></span>
          }
        </div>
        <div class="ps__meta">
          <span class="ps__label">{{ label() }}</span>
          <span class="mono ps__guesses">≈ 10^{{ guessesLog10() }} tentativas</span>
        </div>
        @if (score() < 2) {
          <p class="ps__hint">
            Prefira uma frase longa e única. Quanto mais entropia, mais cara fica
            a força-bruta contra o Argon2id.
          </p>
        }
      </div>
    }
  `,
  styles: [
    `
      .ps {
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        margin-top: var(--sp-1);
      }
      .ps__bars {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 4px;
      }
      .ps__bar {
        height: 4px;
        border-radius: 2px;
        background: var(--rule);
        transition: background 0.2s ease;
      }
      /* fraca (<2): vermelho funcional */
      .ps__bars[data-score='0'] .ps__bar.is-on,
      .ps__bars[data-score='1'] .ps__bar.is-on {
        background: var(--danger);
      }
      /* razoável: tinta neutra */
      .ps__bars[data-score='2'] .ps__bar.is-on {
        background: var(--ink);
      }
      /* forte/muito forte: violeta = autorizado */
      .ps__bars[data-score='3'] .ps__bar.is-on,
      .ps__bars[data-score='4'] .ps__bar.is-on {
        background: var(--hectograph);
      }
      .ps__meta {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: var(--sp-3);
        font-size: var(--fs-sm);
      }
      .ps__label {
        font-weight: 600;
      }
      .ps__bars[data-score='0'] ~ .ps__meta .ps__label,
      .ps__bars[data-score='1'] ~ .ps__meta .ps__label {
        color: var(--danger);
      }
      .ps__bars[data-score='3'] ~ .ps__meta .ps__label,
      .ps__bars[data-score='4'] ~ .ps__meta .ps__label {
        color: var(--hectograph);
      }
      .ps__guesses {
        color: var(--silver-halide);
        font-size: var(--fs-eyebrow);
      }
      .ps__hint {
        font-size: var(--fs-sm);
        color: var(--silver-halide);
        margin: 0;
      }
    `,
  ],
})
export class PasswordStrength {
  readonly value = input<string>('');
  readonly scoreChange = output<number>();

  private readonly result = computed(() => {
    const v = this.value();
    return v ? zxcvbn(v) : null;
  });

  protected readonly score = computed(() => this.result()?.score ?? 0);
  protected readonly label = computed(() => LABELS[this.score()]);
  protected readonly guessesLog10 = computed(() =>
    Math.max(0, Math.round(this.result()?.guesses_log10 ?? 0)),
  );
  protected readonly slots = [0, 1, 2, 3, 4];

  constructor() {
    effect(() => this.scoreChange.emit(this.score()));
  }
}
