import { computed, Injectable, signal } from '@angular/core';

/**
 * Estado de sessão — EM MEMÓRIA apenas, de propósito.
 *
 * O JWT e a symmetric key nunca tocam disco (localStorage/sessionStorage). Isso
 * torna a fronteira honesta: um refresh apaga tudo e exige re-derivar a chave a
 * partir da master password. É o custo intencional do zero-knowledge.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly _token = signal<string | null>(null);
  private readonly _email = signal<string | null>(null);
  private readonly _symmetricKey = signal<CryptoKey | null>(null);

  readonly token = this._token.asReadonly();
  readonly email = this._email.asReadonly();
  readonly symmetricKey = this._symmetricKey.asReadonly();

  readonly isAuthenticated = computed(() => this._token() !== null);
  readonly isUnlocked = computed(() => this._symmetricKey() !== null);

  set(token: string, email: string, symmetricKey: CryptoKey): void {
    this._token.set(token);
    this._email.set(email);
    this._symmetricKey.set(symmetricKey);
  }

  clear(): void {
    this._token.set(null);
    this._email.set(null);
    this._symmetricKey.set(null);
  }
}
