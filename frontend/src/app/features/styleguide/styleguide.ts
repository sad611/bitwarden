import { Component, signal } from '@angular/core';
import { RevealText } from '../../shared/reveal-text';

interface Swatch {
  name: string;
  varName: string;
  hex: string;
  role: string;
  onDark?: boolean;
}

@Component({
  selector: 'app-styleguide',
  standalone: true,
  imports: [RevealText],
  template: `
    <div class="sg">
      <header class="sg__head registration">
        <p class="eyebrow">Cofre · sistema de design · efêmero</p>
        <h1>Declassified</h1>
        <p class="sg__lede text-muted">
          Amostra dos tokens de <code>styles.css</code>. O que aparece redigido na
          tela é o que o banco guarda; decifrar é um ato que você autoriza.
        </p>
      </header>

      <!-- §1 cor -->
      <section class="sg__sec">
        <p class="eyebrow">§1 · paleta</p>
        <div class="sw-grid">
          @for (s of swatches; track s.name) {
            <div class="sw">
              <div
                class="sw__chip"
                [style.background]="s.hex"
                [class.sw__chip--border]="!s.onDark"
              ></div>
              <div class="sw__meta">
                <strong>{{ s.name }}</strong>
                <span class="mono sw__hex">{{ s.hex }}</span>
                <span class="text-muted">{{ s.role }}</span>
              </div>
            </div>
          }
        </div>
      </section>

      <!-- §2 tipografia -->
      <section class="sg__sec">
        <p class="eyebrow">§2 · escala de tipos</p>
        <div class="panel sg__panel stack gap-3">
          <span style="font-family:var(--font-display);font-size:var(--fs-hero);font-weight:700;line-height:1.05">
            Cofre — 48 Archivo
          </span>
          <h1>Título de página — 33 Archivo 600</h1>
          <h2>Título de seção — 27 Archivo 600</h2>
          <h3>Título de item — 22 Archivo 600</h3>
          <p style="font-size:var(--fs-title);font-weight:600">Subtítulo — 19 Public Sans 600</p>
          <p>Corpo — 16 Public Sans. Texto de interface, direção, ajuda.</p>
          <p class="text-muted" style="font-size:var(--fs-sm)">Legenda/meta — 14 Public Sans</p>
          <p class="eyebrow">Eyebrow — 11 IBM Plex Mono uppercase</p>
          <p class="mono" style="font-size:var(--fs-mono)">
            Dado sensível — 14 IBM Plex Mono · 9f2ac41d7e08b6 · 0/O 1/l/I
          </p>
        </div>
      </section>

      <!-- §3 controles -->
      <section class="sg__sec">
        <p class="eyebrow">§3 · controles</p>
        <div class="panel sg__panel stack gap-5">
          <div class="row wrap gap-3">
            <button class="btn btn-primary">Destravar cofre</button>
            <button class="btn btn-ghost">Cancelar</button>
            <button class="btn btn-danger">Apagar item</button>
            <button class="btn btn-primary" disabled>Derivando…</button>
          </div>
          <div class="row wrap gap-4">
            <span class="stamp">Decrypted · verified</span>
            <span class="chip">AES-256-GCM</span>
            <span class="led">Redigido</span>
            <span class="led is-open">Declassificado</span>
          </div>
          <div class="sg__fields">
            <div class="field">
              <label for="sg-a">Campo normal</label>
              <input id="sg-a" class="input" placeholder="voce@exemplo.com" />
              <span class="field-hint">Dica com direção, na voz da interface.</span>
            </div>
            <div class="field">
              <label for="sg-b">Campo com erro</label>
              <input id="sg-b" class="input is-invalid" value="curta" />
              <span class="field-error">Senha mestra fraca demais para continuar.</span>
            </div>
          </div>
        </div>
      </section>

      <!-- §4 assinatura -->
      <section class="sg__sec">
        <p class="eyebrow">§4 · elemento-assinatura — cifrado → decifrado</p>
        <div class="panel sg__panel sg__signature" [class.is-open]="open()">
          <div class="stack gap-2 grow">
            <div class="row spread">
              <h3>Senha do e-mail</h3>
              @if (open()) {
                <span class="stamp">Decrypted · verified</span>
              }
            </div>
            <app-reveal
              [plain]="secret"
              [cipher]="blob"
              [revealed]="open()"
              eyebrow="AES-256-GCM · IV 9f3a1c… · 88 B"
            />
          </div>
          <button class="btn" [class.btn-primary]="!open()" [class.btn-ghost]="open()" (click)="toggle()">
            {{ open() ? 'Redigir de novo' : 'Desclassificar' }}
          </button>
        </div>
        <p class="text-muted" style="font-size:var(--fs-sm);margin-top:var(--sp-3)">
          O blob mostrado é o ciphertext real; ao desclassificar, ele revela o
          plaintext coluna a coluna. Com <code>prefers-reduced-motion</code>, faz
          um cross-fade sem varredura.
        </p>
      </section>
    </div>
  `,
  styles: [
    `
      .sg {
        max-width: 920px;
        margin: 0 auto;
        padding: var(--sp-8) var(--sp-5) 96px;
        display: flex;
        flex-direction: column;
        gap: var(--sp-8);
      }
      .sg__head {
        padding: var(--sp-5);
      }
      .sg__head h1 {
        font-size: var(--fs-hero);
        font-weight: 700;
        margin: var(--sp-2) 0;
      }
      .sg__lede {
        max-width: 52ch;
      }
      .sg__sec {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .sg__panel {
        padding: var(--sp-5);
      }
      .sw-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: var(--sp-4);
      }
      .sw {
        display: flex;
        gap: var(--sp-3);
        align-items: flex-start;
      }
      .sw__chip {
        width: 44px;
        height: 44px;
        border-radius: var(--r-input);
        flex: none;
        box-shadow: var(--shadow-photostat);
      }
      .sw__chip--border {
        border: 1px solid var(--rule-strong);
      }
      .sw__meta {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: var(--fs-sm);
      }
      .sw__hex {
        font-size: var(--fs-eyebrow);
        color: var(--silver-halide);
      }
      .sg__fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: var(--sp-4);
      }
      .sg__signature {
        display: flex;
        gap: var(--sp-5);
        align-items: center;
        border-left: 3px solid transparent;
        transition: border-color 0.3s ease, background 0.3s ease;
      }
      .sg__signature.is-open {
        border-left-color: var(--hectograph);
        background: linear-gradient(90deg, var(--hectograph-wash), var(--vellum) 60%);
      }
      @media (max-width: 640px) {
        .sg__signature {
          flex-direction: column;
          align-items: stretch;
        }
      }
    `,
  ],
})
export class Styleguide {
  protected readonly open = signal(false);
  protected toggle() {
    this.open.update((v) => !v);
  }

  protected readonly secret = 'tR7!mQ2$vX9pL#4w';
  protected readonly blob =
    'k4Jz1Qb9r0Xc7TfY2mN8pWvA3sD6gHhLkP0oI9uYtReWq5xZ' +
    'c2Vb3Nm4Kj5Hg6Fd7Sa8Pq9Wo0Ei1Ru2Ty3Ui4Op5As6Df7==';

  protected readonly swatches: Swatch[] = [
    { name: 'Photostat', varName: '--photostat', hex: '#DDE1E4', role: 'Fundo do app' },
    { name: 'Vellum', varName: '--vellum', hex: '#F0F2F3', role: 'Superfícies elevadas' },
    { name: 'India Ink', varName: '--ink', hex: '#13171D', role: 'Texto + cipher', onDark: true },
    { name: 'Silver Halide', varName: '--silver-halide', hex: '#4C555E', role: 'Texto secundário', onDark: true },
    { name: 'Hectograph', varName: '--hectograph', hex: '#5B21B6', role: 'Acento: decifrado', onDark: true },
    { name: 'Hectograph Wash', varName: '--hectograph-wash', hex: '#ECE6F7', role: 'Fundo autorizado' },
    { name: 'Danger', varName: '--danger', hex: '#B42318', role: 'Só erro/destrutivo', onDark: true },
  ];
}
