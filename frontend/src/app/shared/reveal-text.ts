import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

interface Glyph {
  ch: string;
  settled: boolean;
}

const SCRAMBLE_POOL = 'ABCDEF0123456789abcdef/+=';

/**
 * Elemento-assinatura: a "passagem de desclassificação".
 *
 * Estado travado -> mostra o `cipher` REAL (base64/hex do encrypted_blob) em mono,
 * ilegível. Ao `revealed` virar true, uma linha de scanner varre e o plaintext
 * "revela" caractere a caractere (microfilme). Respeita prefers-reduced-motion.
 * Zero reflow: cipher e plaintext dividem a mesma caixa de altura fixa.
 */
@Component({
  selector: 'app-reveal',
  standalone: true,
  template: `
    @if (eyebrow()) {
      <p class="reveal__eye eyebrow">{{ eyebrow() }}</p>
    }
    <div
      class="reveal"
      [class.is-revealed]="revealed()"
      [class.is-animating]="animating()"
    >
      <div class="reveal__scan" aria-hidden="true"></div>
      <div class="reveal__cipher mono" aria-hidden="true">{{ cipher() }}</div>
      <div class="reveal__plain mono" [attr.aria-hidden]="!revealed()">
        @for (g of display(); track $index) {
          <span class="g" [class.is-settled]="g.settled">{{ g.ch }}</span>
        }
      </div>
      <span class="visually-hidden">{{
        revealed() ? plain() : 'Conteúdo cifrado, travado.'
      }}</span>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .reveal__eye {
        margin-bottom: 6px;
      }
      .reveal {
        position: relative;
        min-height: 3em;
        padding: 2px 0;
      }
      .reveal__cipher {
        color: var(--silver-halide);
        font-size: var(--fs-mono);
        line-height: 1.5;
        word-break: break-all;
        max-height: 3em;
        overflow: hidden;
        transition: opacity 0.25s ease;
        -webkit-mask-image: linear-gradient(#000 60%, transparent);
        mask-image: linear-gradient(#000 60%, transparent);
      }
      .reveal.is-revealed .reveal__cipher {
        opacity: 0;
        pointer-events: none;
      }
      .reveal__plain {
        position: absolute;
        inset: 0;
        font-size: var(--fs-mono);
        line-height: 1.5;
        color: var(--ink);
        opacity: 0;
        word-break: break-all;
        transition: opacity 0.2s ease;
      }
      .reveal.is-revealed .reveal__plain {
        opacity: 1;
      }
      .reveal__plain .g {
        color: var(--hectograph);
        transition: color 0.3s ease;
      }
      .reveal__plain .g.is-settled {
        color: var(--ink);
      }
      .reveal__scan {
        position: absolute;
        top: -3px;
        bottom: -3px;
        width: 1.5px;
        left: 0;
        background: var(--hectograph-scan);
        box-shadow: 0 0 7px var(--hectograph-scan);
        opacity: 0;
        pointer-events: none;
      }
      .reveal.is-animating .reveal__scan {
        animation: reveal-scan 380ms cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
      }
      @keyframes reveal-scan {
        0% {
          opacity: 1;
          left: 0;
        }
        100% {
          opacity: 0;
          left: 100%;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .reveal.is-animating .reveal__scan {
          animation: none;
        }
      }
    `,
  ],
})
export class RevealText {
  /** Plaintext a revelar (ex.: a senha decifrada). */
  readonly plain = input.required<string>();
  /** Ciphertext real mostrado no estado travado (base64/hex do blob). */
  readonly cipher = input<string>('');
  /** true = desclassificado (roda a animação de revelação). */
  readonly revealed = input<boolean>(false);
  /** Leitura cripto opcional (ex.: "AES-256-GCM · IV 9f3a…"). */
  readonly eyebrow = input<string>('');

  protected readonly display = signal<Glyph[]>([]);
  protected readonly animating = signal(false);

  private raf = 0;
  private readonly reduceMotion =
    typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf));
    effect(() => {
      const rev = this.revealed();
      untracked(() => (rev ? this.run() : this.reset()));
    });
  }

  private reset(): void {
    cancelAnimationFrame(this.raf);
    this.animating.set(false);
    this.display.set([]);
  }

  private run(): void {
    const chars = [...this.plain()];
    cancelAnimationFrame(this.raf);

    if (this.reduceMotion || chars.length === 0) {
      this.display.set(chars.map((ch) => ({ ch, settled: true })));
      this.animating.set(false);
      return;
    }

    this.animating.set(true);
    const stagger = 18; // ms por coluna
    const dur = 150; // ms de embaralho por glyph
    const total = chars.length * stagger + dur + 60;
    const start = performance.now();

    const tick = (now: number) => {
      const t = now - start;
      this.display.set(
        chars.map((ch, i) => {
          const s = i * stagger;
          if (t >= s + dur) return { ch, settled: true };
          return { ch: this.randGlyph(), settled: false };
        }),
      );
      if (t < total) {
        this.raf = requestAnimationFrame(tick);
      } else {
        this.display.set(chars.map((ch) => ({ ch, settled: true })));
        this.animating.set(false);
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  private randGlyph(): string {
    return SCRAMBLE_POOL[Math.floor(Math.random() * SCRAMBLE_POOL.length)];
  }
}
