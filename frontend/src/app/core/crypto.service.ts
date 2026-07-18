import { Injectable } from '@angular/core';
import { argon2id } from 'hash-wasm';
import {
  Bytes,
  fromBase64,
  randomBytes,
  toBase64,
  utf8Decode,
  utf8Encode,
} from './encoding';

/** Parâmetros do Argon2id do cliente (guardados por usuário em kdf_params). */
export interface KdfParams {
  type: 'argon2id';
  m: number; // memória em KiB
  t: number; // iterações
  p: number; // paralelismo
  version: number; // 19 (0x13)
  hashLen: number; // 32
}

/** O payload EXATO que o cliente envia ao servidor no cadastro. Nada além disto. */
export interface RegistrationPayload {
  email: string;
  kdf_salt: string; // base64
  kdf_params: KdfParams;
  auth_hash: string; // base64 da AUTH KEY (derivado que NÃO abre o cofre)
  protected_symmetric_key: string; // base64 (symmetric key cifrada com a stretch key)
  symmetric_key_iv: string; // base64
}

export interface RegistrationBundle {
  payload: RegistrationPayload;
  /** Symmetric key da sessão, já importada e NÃO-extraível. Fica só em memória. */
  symmetricKey: CryptoKey;
}

export interface EncryptedItem {
  encrypted_blob: string; // base64 (ciphertext || tag)
  iv: string; // base64 (12 bytes)
}

export const DEFAULT_KDF_PARAMS: KdfParams = {
  type: 'argon2id',
  m: 65536, // 64 MiB
  t: 3,
  p: 4,
  version: 19,
  hashLen: 32,
};

// Domain separation (ver CRYPTO.md). Contextos DISTINTOS para chave de cifra vs. auth.
const INFO_STRETCH = 'zkvault|v1|stretch-key';
const INFO_AUTH = 'zkvault|v1|auth-hash';

/**
 * CryptoService — toda a cripto sensível do cliente vive aqui.
 *
 * A master password, a master key e a symmetric key em claro NUNCA saem daqui:
 * a symmetric key é importada como CryptoKey não-extraível e devolvida como
 * "handle" opaco para a sessão; o resto é descartado após o uso.
 */
@Injectable({ providedIn: 'root' })
export class CryptoService {
  // ---------------------------------------------------------------- Derivação
  /** master password + salt -> Argon2id -> MASTER KEY (32 bytes). Cara de propósito. */
  async deriveMasterKey(
    password: string,
    salt: Bytes,
    params: KdfParams,
  ): Promise<Bytes> {
    const hash = await argon2id({
      password,
      salt,
      iterations: params.t,
      parallelism: params.p,
      memorySize: params.m,
      hashLength: params.hashLen,
      outputType: 'binary',
    });
    return new Uint8Array(hash);
  }

  /** MASTER KEY -> HKDF(info=stretch) -> STRETCH KEY (embrulha a symmetric key). */
  deriveStretchKey(masterKey: Bytes): Promise<Bytes> {
    return this.hkdfExpand(masterKey, INFO_STRETCH);
  }

  /** MASTER KEY -> HKDF(info=auth) -> AUTH KEY. É o ÚNICO derivado que vai ao servidor. */
  deriveAuthKey(masterKey: Bytes): Promise<Bytes> {
    return this.hkdfExpand(masterKey, INFO_AUTH);
  }

  /** Conveniência: AUTH KEY em base64, pronta para o campo auth_hash. */
  async deriveAuthHashB64(masterKey: Bytes): Promise<string> {
    return toBase64(await this.deriveAuthKey(masterKey));
  }

  private async hkdfExpand(
    masterKey: Bytes,
    info: string,
    length = 32,
  ): Promise<Bytes> {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      masterKey,
      'HKDF',
      false,
      ['deriveBits'],
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: new Uint8Array(0),
        info: utf8Encode(info),
      },
      baseKey,
      length * 8,
    );
    return new Uint8Array(bits);
  }

  // ------------------------------------------------------------- Symmetric key
  /** 32 bytes aleatórios: a chave que cifra os itens do cofre. */
  generateSymmetricKeyBytes(): Bytes {
    return randomBytes(32);
  }

  /** Importa os 32 bytes como CryptoKey AES-GCM NÃO-extraível (handle de sessão). */
  importSymmetricKey(bytes: Bytes): Promise<CryptoKey> {
    return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ]);
  }

  /** Embrulha a symmetric key com a stretch key (AES-256-GCM). */
  async wrapSymmetricKey(
    symmetricKeyBytes: Bytes,
    stretchKey: Bytes,
  ): Promise<{ protectedKey: Bytes; iv: Bytes }> {
    const iv = randomBytes(12);
    const aesKey = await crypto.subtle.importKey(
      'raw',
      stretchKey,
      'AES-GCM',
      false,
      ['encrypt'],
    );
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      symmetricKeyBytes,
    );
    return { protectedKey: new Uint8Array(ct), iv };
  }

  /** Desembrulha a symmetric key com a stretch key. Lança se a senha estiver errada. */
  async unwrapSymmetricKey(
    protectedKey: Bytes,
    iv: Bytes,
    stretchKey: Bytes,
  ): Promise<Bytes> {
    const aesKey = await crypto.subtle.importKey(
      'raw',
      stretchKey,
      'AES-GCM',
      false,
      ['decrypt'],
    );
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      protectedKey,
    );
    return new Uint8Array(pt);
  }

  // ---------------------------------------------------------- Itens do cofre
  /** Cifra um objeto (título, senha, ...) com AES-256-GCM e IV único. */
  async encryptItem(item: unknown, symmetricKey: CryptoKey): Promise<EncryptedItem> {
    const iv = randomBytes(12);
    const data = utf8Encode(JSON.stringify(item));
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      symmetricKey,
      data,
    );
    return { encrypted_blob: toBase64(new Uint8Array(ct)), iv: toBase64(iv) };
  }

  /** Decifra um item. Lança se o blob/IV/chave não baterem (tag GCM inválido). */
  async decryptItem<T = unknown>(
    encryptedBlobB64: string,
    ivB64: string,
    symmetricKey: CryptoKey,
  ): Promise<T> {
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(ivB64) },
      symmetricKey,
      fromBase64(encryptedBlobB64),
    );
    return JSON.parse(utf8Decode(new Uint8Array(pt))) as T;
  }

  // ------------------------------------------------------ Fluxos de alto nível
  /**
   * Monta TUDO do cadastro no cliente e devolve (a) o payload zero-knowledge e
   * (b) a symmetric key da sessão. O servidor recebe só `bundle.payload`.
   */
  async buildRegistration(
    email: string,
    password: string,
    params: KdfParams = DEFAULT_KDF_PARAMS,
  ): Promise<RegistrationBundle> {
    const salt = randomBytes(16);
    const masterKey = await this.deriveMasterKey(password, salt, params);
    const stretchKey = await this.deriveStretchKey(masterKey);
    const authHash = await this.deriveAuthHashB64(masterKey);

    const symmetricKeyBytes = this.generateSymmetricKeyBytes();
    const { protectedKey, iv } = await this.wrapSymmetricKey(
      symmetricKeyBytes,
      stretchKey,
    );
    const symmetricKey = await this.importSymmetricKey(symmetricKeyBytes);

    return {
      payload: {
        email,
        kdf_salt: toBase64(salt),
        kdf_params: params,
        auth_hash: authHash,
        protected_symmetric_key: toBase64(protectedKey),
        symmetric_key_iv: toBase64(iv),
      },
      symmetricKey,
    };
  }

  /**
   * Deriva a partir da senha o auth_hash (para enviar no login) e mantém a
   * master key para, em seguida, desembrulhar a symmetric key.
   */
  async deriveForLogin(
    password: string,
    saltB64: string,
    params: KdfParams,
  ): Promise<{ authHashB64: string; masterKey: Bytes }> {
    const masterKey = await this.deriveMasterKey(
      password,
      fromBase64(saltB64),
      params,
    );
    const authHashB64 = await this.deriveAuthHashB64(masterKey);
    return { authHashB64, masterKey };
  }

  /**
   * Com a master key e o material que o servidor devolveu no login, desembrulha
   * a symmetric key e a importa como CryptoKey de sessão (não-extraível).
   */
  async unlockSession(
    masterKey: Bytes,
    protectedSymmetricKeyB64: string,
    symmetricKeyIvB64: string,
  ): Promise<CryptoKey> {
    const stretchKey = await this.deriveStretchKey(masterKey);
    const symmetricKeyBytes = await this.unwrapSymmetricKey(
      fromBase64(protectedSymmetricKeyB64),
      fromBase64(symmetricKeyIvB64),
      stretchKey,
    );
    return this.importSymmetricKey(symmetricKeyBytes);
  }
}
