import { computed, Injectable, signal } from '@angular/core';

/**
 * Estado de sessão — EM MEMÓRIA apenas, de propósito.
 *
 * O JWT, a symmetric key e as chaves privadas nunca tocam disco. Um refresh apaga
 * tudo e exige re-derivar a partir da master password. É o custo do zero-knowledge.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly _token = signal<string | null>(null);
  private readonly _email = signal<string | null>(null);
  private readonly _symmetricKey = signal<CryptoKey | null>(null);
  private readonly _encPrivateKey = signal<CryptoKey | null>(null);
  private readonly _sigPrivateKey = signal<CryptoKey | null>(null);

  readonly token = this._token.asReadonly();
  readonly email = this._email.asReadonly();
  readonly symmetricKey = this._symmetricKey.asReadonly();
  /** RSA-OAEP privada: desembrulha item keys de shares recebidos. */
  readonly encPrivateKey = this._encPrivateKey.asReadonly();
  /** RSA-PSS privada: assina shares enviados. */
  readonly sigPrivateKey = this._sigPrivateKey.asReadonly();

  readonly isAuthenticated = computed(() => this._token() !== null);
  readonly isUnlocked = computed(() => this._symmetricKey() !== null);

  set(
    token: string,
    email: string,
    symmetricKey: CryptoKey,
    encPrivateKey: CryptoKey,
    sigPrivateKey: CryptoKey,
  ): void {
    this._token.set(token);
    this._email.set(email);
    this._symmetricKey.set(symmetricKey);
    this._encPrivateKey.set(encPrivateKey);
    this._sigPrivateKey.set(sigPrivateKey);
  }

  clear(): void {
    this._token.set(null);
    this._email.set(null);
    this._symmetricKey.set(null);
    this._encPrivateKey.set(null);
    this._sigPrivateKey.set(null);
  }
}
