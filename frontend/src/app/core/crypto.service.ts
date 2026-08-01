import { Injectable } from '@angular/core';
import { argon2id } from 'hash-wasm';
import {
  Bytes,
  fromBase64,
  randomBytes,
  toBase64,
  toHex,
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
  // --- compartilhamento (par de chaves assimétrico) ---
  public_enc_key: string; // base64 spki (RSA-OAEP) — público, para receber shares
  public_sig_key: string; // base64 spki (RSA-PSS) — público, para verificar assinaturas
  protected_private_bundle: string; // base64 — as duas privadas cifradas com a symmetric key
  private_bundle_iv: string; // base64
}

/** Chaves privadas de sessão (só em memória, não-extraíveis). */
export interface SessionPrivateKeys {
  encPrivateKey: CryptoKey; // RSA-OAEP: desembrulha item keys de shares recebidos
  sigPrivateKey: CryptoKey; // RSA-PSS: assina os shares que eu envio
}

export interface RegistrationBundle extends SessionPrivateKeys {
  payload: RegistrationPayload;
  /** Symmetric key da sessão, já importada e NÃO-extraível. Fica só em memória. */
  symmetricKey: CryptoKey;
}

export interface EncryptedItem {
  encrypted_blob: string; // base64 (ciphertext || tag)
  iv: string; // base64 (12 bytes)
}

/** Cryptograma de um item compartilhado. O servidor só faz relay disto. */
export interface ShareCryptogram {
  encrypted_blob: string; // base64 AES-256-GCM(itemKey, plaintext)
  iv: string; // base64
  wrapped_key: string; // base64 RSA-OAEP(pubkey_do_destinatário, itemKey)
  signature: string; // base64 RSA-PSS(sig_priv_do_remetente, dados do share)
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

// Compartilhamento assimétrico. Chaves de 2048 bits, SHA-256.
const RSA_OAEP_PARAMS = {
  name: 'RSA-OAEP',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
} as const;
const RSA_PSS_PARAMS = {
  name: 'RSA-PSS',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
} as const;
const PSS_SALT_LEN = 32;

/** Bytes canônicos assinados num share: liga conteúdo + remetente + destinatário. */
function canonicalShare(
  encryptedBlob: string,
  iv: string,
  wrappedKey: string,
  fromEmail: string,
  toEmail: string,
): Bytes {
  return utf8Encode(
    JSON.stringify({
      encrypted_blob: encryptedBlob,
      iv,
      wrapped_key: wrappedKey,
      from: fromEmail,
      to: toEmail,
    }),
  );
}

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

    // Par de chaves assimétrico (compartilhamento). As públicas vão em claro; as
    // privadas vão cifradas com a symmetric key (como um item do cofre).
    const enc = (await crypto.subtle.generateKey(RSA_OAEP_PARAMS, true, [
      'encrypt',
      'decrypt',
    ])) as CryptoKeyPair;
    const sig = (await crypto.subtle.generateKey(RSA_PSS_PARAMS, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;

    const encPubSpki = new Uint8Array(
      await crypto.subtle.exportKey('spki', enc.publicKey),
    );
    const sigPubSpki = new Uint8Array(
      await crypto.subtle.exportKey('spki', sig.publicKey),
    );
    const encPrivPkcs8 = new Uint8Array(
      await crypto.subtle.exportKey('pkcs8', enc.privateKey),
    );
    const sigPrivPkcs8 = new Uint8Array(
      await crypto.subtle.exportKey('pkcs8', sig.privateKey),
    );

    const bundle = await this.encryptItem(
      { enc: toBase64(encPrivPkcs8), sig: toBase64(sigPrivPkcs8) },
      symmetricKey,
    );
    const { encPrivateKey, sigPrivateKey } = await this.importPrivateKeys(
      encPrivPkcs8,
      sigPrivPkcs8,
    );

    return {
      payload: {
        email,
        kdf_salt: toBase64(salt),
        kdf_params: params,
        auth_hash: authHash,
        protected_symmetric_key: toBase64(protectedKey),
        symmetric_key_iv: toBase64(iv),
        public_enc_key: toBase64(encPubSpki),
        public_sig_key: toBase64(sigPubSpki),
        protected_private_bundle: bundle.encrypted_blob,
        private_bundle_iv: bundle.iv,
      },
      symmetricKey,
      encPrivateKey,
      sigPrivateKey,
    };
  }

  // ---------------------------------------------- Compartilhamento assimétrico
  private async importPrivateKeys(
    encPrivPkcs8: Bytes,
    sigPrivPkcs8: Bytes,
  ): Promise<SessionPrivateKeys> {
    const encPrivateKey = await crypto.subtle.importKey(
      'pkcs8',
      encPrivPkcs8,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['decrypt'],
    );
    const sigPrivateKey = await crypto.subtle.importKey(
      'pkcs8',
      sigPrivPkcs8,
      { name: 'RSA-PSS', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    return { encPrivateKey, sigPrivateKey };
  }

  /** No login, decifra o bundle de chaves privadas com a symmetric key. */
  async decryptPrivateKeys(
    symmetricKey: CryptoKey,
    bundleB64: string,
    ivB64: string,
  ): Promise<SessionPrivateKeys> {
    const bundle = await this.decryptItem<{ enc: string; sig: string }>(
      bundleB64,
      ivB64,
      symmetricKey,
    );
    return this.importPrivateKeys(fromBase64(bundle.enc), fromBase64(bundle.sig));
  }

  /**
   * Cria um share de um item para um destinatário: cifra o item com uma itemKey
   * aleatória, embrulha a itemKey com a chave pública do destinatário e ASSINA
   * o conjunto com a chave de assinatura do remetente.
   */
  async createShare(
    plain: unknown,
    recipientEncPubB64: string,
    senderSigPrivate: CryptoKey,
    fromEmail: string,
    toEmail: string,
  ): Promise<ShareCryptogram> {
    const itemKeyBytes = randomBytes(32);
    const itemKey = await this.importSymmetricKey(itemKeyBytes);
    const enc = await this.encryptItem(plain, itemKey);

    const recipientPub = await crypto.subtle.importKey(
      'spki',
      fromBase64(recipientEncPubB64),
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['encrypt'],
    );
    const wrapped = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, recipientPub, itemKeyBytes),
    );
    const wrapped_key = toBase64(wrapped);

    const canonical = canonicalShare(
      enc.encrypted_blob,
      enc.iv,
      wrapped_key,
      fromEmail,
      toEmail,
    );
    const sigBytes = new Uint8Array(
      await crypto.subtle.sign(
        { name: 'RSA-PSS', saltLength: PSS_SALT_LEN },
        senderSigPrivate,
        canonical,
      ),
    );

    return {
      encrypted_blob: enc.encrypted_blob,
      iv: enc.iv,
      wrapped_key,
      signature: toBase64(sigBytes),
    };
  }

  /**
   * Abre um share recebido: verifica a assinatura do remetente, desembrulha a
   * itemKey com a própria chave privada e decifra o item.
   */
  async openShare<T = unknown>(
    cg: ShareCryptogram & { from_email: string; to_email: string },
    senderSigPubB64: string,
    encPrivate: CryptoKey,
  ): Promise<{ plain: T; verified: boolean }> {
    const senderPub = await crypto.subtle.importKey(
      'spki',
      fromBase64(senderSigPubB64),
      { name: 'RSA-PSS', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const canonical = canonicalShare(
      cg.encrypted_blob,
      cg.iv,
      cg.wrapped_key,
      cg.from_email,
      cg.to_email,
    );
    const verified = await crypto.subtle.verify(
      { name: 'RSA-PSS', saltLength: PSS_SALT_LEN },
      senderPub,
      fromBase64(cg.signature),
      canonical,
    );

    const itemKeyBytes = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'RSA-OAEP' },
        encPrivate,
        fromBase64(cg.wrapped_key),
      ),
    );
    const itemKey = await this.importSymmetricKey(itemKeyBytes);
    const plain = await this.decryptItem<T>(cg.encrypted_blob, cg.iv, itemKey);
    return { plain, verified };
  }

  /** Fingerprint (SHA-256 hex) das chaves públicas — para verificação fora de banda. */
  async fingerprint(encPubB64: string, sigPubB64: string): Promise<string> {
    const a = fromBase64(encPubB64);
    const b = fromBase64(sigPubB64);
    const cat = new Uint8Array(a.length + b.length);
    cat.set(a, 0);
    cat.set(b, a.length);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', cat));
    return toHex(digest);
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
