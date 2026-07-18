import { Component } from '@angular/core';

/**
 * Indicador HONESTO de derivação de chave. O Argon2id no browser leva um tempo
 * perceptível — em vez de um spinner mudo, dizemos por que é lento (é caro DE
 * PROPÓSITO, por segurança). Vira ponto pedagógico.
 */
@Component({
  selector: 'app-deriving-notice',
  standalone: true,
  template: `
    <div class="dn" role="status" aria-live="polite">
      <div class="dn__bar"><span class="dn__fill"></span></div>
      <div class="dn__text">
        <p class="eyebrow">Derivando sua chave mestra</p>
        <p class="dn__why">
          Argon2id, 64&nbsp;MiB de memória. É lento de propósito — encarece a
          força-bruta contra a sua senha. Espere um instante.
        </p>
      </div>
    </div>
  `,
  styles: [
    `
      .dn {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        padding: var(--sp-4);
        border: 1px solid var(--hectograph);
        background: var(--hectograph-wash);
        border-radius: var(--r-input);
      }
      .dn__bar {
        height: 4px;
        border-radius: 2px;
        background: rgba(91, 33, 182, 0.18);
        overflow: hidden;
      }
      .dn__fill {
        display: block;
        height: 100%;
        width: 40%;
        border-radius: 2px;
        background: var(--hectograph);
        animation: dn-slide 1.1s ease-in-out infinite;
      }
      @keyframes dn-slide {
        0% {
          transform: translateX(-120%);
        }
        100% {
          transform: translateX(320%);
        }
      }
      .dn__why {
        font-size: var(--fs-sm);
        color: var(--ink);
        margin: var(--sp-1) 0 0;
        line-height: 1.5;
      }
      @media (prefers-reduced-motion: reduce) {
        .dn__fill {
          animation: none;
          width: 100%;
          opacity: 0.6;
        }
      }
    `,
  ],
})
export class DerivingNotice {}
