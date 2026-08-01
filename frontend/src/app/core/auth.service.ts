import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { ApiService } from './api.service';
import { CryptoService } from './crypto.service';
import { SessionService } from './session.service';

/** Erro com mensagem já pronta para a UI (na voz da interface, com direção). */
export class AuthError extends Error {}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly crypto = inject(CryptoService);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  /** true enquanto o Argon2id roda (para o indicador honesto de "derivando"). */
  readonly deriving = signal(false);

  async register(email: string, password: string): Promise<void> {
    await this.withDerivation(async () => {
      let bundle;
      try {
        // Deriva chaves, gera + protege a symmetric key. Tudo no cliente.
        bundle = await this.crypto.buildRegistration(email, password);
      } catch {
        throw new AuthError('Não foi possível derivar sua chave. Tente de novo.');
      }
      try {
        const res = await this.api.register(bundle.payload);
        this.session.set(
          res.token,
          email,
          bundle.symmetricKey,
          bundle.encPrivateKey,
          bundle.sigPrivateKey,
        );
      } catch (e) {
        throw this.mapHttpError(e, {
          409: 'Já existe uma conta com este e-mail. Tente entrar.',
        });
      }
    });
  }

  async login(email: string, password: string): Promise<void> {
    await this.withDerivation(async () => {
      // 1) descobre salt/params (não são segredo) e re-deriva a master key
      let authHashB64: string;
      let masterKey;
      try {
        const pre = await this.api.prelogin(email);
        const derived = await this.crypto.deriveForLogin(
          password,
          pre.kdf_salt,
          pre.kdf_params,
        );
        authHashB64 = derived.authHashB64;
        masterKey = derived.masterKey;
      } catch (e) {
        throw this.mapHttpError(e, {});
      }

      // 2) prova a posse da senha (auth hash) e recebe o material cifrado
      let res;
      try {
        res = await this.api.login(email, authHashB64);
      } catch (e) {
        throw this.mapHttpError(e, {
          401: 'E-mail ou senha mestra incorretos.',
        });
      }

      // 3) destrava a symmetric key e as chaves privadas LOCALMENTE
      try {
        const key = await this.crypto.unlockSession(
          masterKey,
          res.protected_symmetric_key,
          res.symmetric_key_iv,
        );
        const { encPrivateKey, sigPrivateKey } = await this.crypto.decryptPrivateKeys(
          key,
          res.protected_private_bundle,
          res.private_bundle_iv,
        );
        this.session.set(res.token, email, key, encPrivateKey, sigPrivateKey);
      } catch {
        throw new AuthError('Não foi possível destravar o cofre.');
      }
    });
  }

  logout(): void {
    this.session.clear();
  }

  private async withDerivation<T>(fn: () => Promise<T>): Promise<T> {
    this.deriving.set(true);
    // Deixa o browser pintar o estado "derivando" antes de bloquear no Argon2id.
    await this.paintTick();
    try {
      return await fn();
    } finally {
      this.deriving.set(false);
    }
  }

  private paintTick(): Promise<void> {
    return new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  }

  private mapHttpError(e: unknown, byStatus: Record<number, string>): AuthError {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) {
        return new AuthError('Sem conexão com o servidor. Verifique e tente de novo.');
      }
      const custom = byStatus[e.status];
      if (custom) return new AuthError(custom);
      const serverMsg = e.error?.message;
      if (typeof serverMsg === 'string') return new AuthError(serverMsg);
    }
    return new AuthError('Algo deu errado. Tente novamente.');
  }
}
