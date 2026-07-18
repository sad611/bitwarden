import { Component } from '@angular/core';

/**
 * Layout das telas de acesso: NÃO é um form centralizado genérico. Dois painéis —
 * à esquerda a "capa do dossiê" (identidade + esquema de derivação com trechos
 * redigidos), à direita a folha de formulário. Empilha no mobile.
 */
@Component({
  selector: 'app-auth-scaffold',
  standalone: true,
  template: `
    <div class="auth">
      <aside class="auth__cover">
        <div class="auth__brand">
          <span class="auth__mark mono">§</span>
          <span class="auth__wordmark">COFRE</span>
        </div>

        <div class="auth__pitch">
          <p class="eyebrow">Gerenciador zero-knowledge</p>
          <h1 class="auth__title">Seu cofre se abre só aqui.</h1>
          <p class="auth__lede">
            A sua senha mestra nunca sai deste dispositivo. Tudo é cifrado no
            navegador antes de subir — o servidor guarda só a cópia redigida.
          </p>
        </div>

        <figure class="auth__schema" aria-hidden="true">
          <figcaption class="eyebrow">Derivação · neste dispositivo</figcaption>
          <pre class="mono auth__pre">senha mestra   <span class="rdct">████████</span>  · nunca sai daqui
   │ Argon2id · 64 MiB
   ▼
master key     <span class="rdct">████████</span>
   ├─ HKDF → stretch key → embrulha a symmetric key
   └─ HKDF → auth hash ───────────────► servidor</pre>
        </figure>

        <p class="auth__foot eyebrow">Cripto no cliente · Web Crypto + Argon2id</p>
      </aside>

      <main class="auth__form">
        <ng-content />
      </main>
    </div>
  `,
  styles: [
    `
      .auth {
        min-height: 100vh;
        display: grid;
        grid-template-columns: 1.05fr 1fr;
      }
      .auth__cover {
        background: var(--ink);
        color: var(--photostat);
        padding: clamp(28px, 5vw, 64px);
        display: flex;
        flex-direction: column;
        gap: var(--sp-7);
        position: relative;
      }
      .auth__cover::after {
        /* marca de registro tênue no canto */
        content: '';
        position: absolute;
        inset: 16px;
        border: 1px solid rgba(221, 225, 228, 0.12);
        pointer-events: none;
      }
      .auth__brand {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        z-index: 1;
      }
      .auth__mark {
        width: 34px;
        height: 34px;
        display: grid;
        place-items: center;
        border: 1px solid rgba(221, 225, 228, 0.4);
        border-radius: var(--r-mark);
        font-size: 18px;
      }
      .auth__wordmark {
        font-family: var(--font-display);
        font-weight: 700;
        letter-spacing: 0.24em;
        font-size: 14px;
      }
      .auth__pitch {
        z-index: 1;
      }
      .auth__pitch .eyebrow {
        color: #b9a9df;
      }
      .auth__title {
        font-size: clamp(28px, 3.4vw, var(--fs-hero));
        color: var(--photostat);
        margin: var(--sp-3) 0;
        max-width: 14ch;
      }
      .auth__lede {
        color: rgba(221, 225, 228, 0.75);
        max-width: 42ch;
        line-height: 1.6;
      }
      .auth__schema {
        margin: 0;
        z-index: 1;
      }
      .auth__schema .eyebrow {
        color: #b9a9df;
        margin-bottom: var(--sp-2);
      }
      .auth__pre {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.7;
        color: rgba(221, 225, 228, 0.82);
        white-space: pre-wrap;
        border-left: 2px solid var(--hectograph);
        padding-left: var(--sp-4);
      }
      .rdct {
        color: transparent;
        background: var(--photostat);
        border-radius: 2px;
        opacity: 0.85;
      }
      .auth__foot {
        margin-top: auto;
        color: rgba(221, 225, 228, 0.5);
        z-index: 1;
      }
      .auth__form {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: clamp(28px, 5vw, 64px);
      }
      @media (max-width: 860px) {
        .auth {
          grid-template-columns: 1fr;
        }
        .auth__cover {
          gap: var(--sp-5);
        }
        .auth__schema {
          display: none;
        }
      }
    `,
  ],
})
export class AuthScaffold {}
