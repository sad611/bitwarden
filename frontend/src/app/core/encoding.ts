/** Utilidades de codificação. Sem dependências — usadas pela cripto do cliente. */

/**
 * Bytes garantidamente apoiados em ArrayBuffer (não SharedArrayBuffer). A Web
 * Crypto API (TS 5.7+) exige `BufferSource = ArrayBufferView<ArrayBuffer>`, então
 * padronizamos todo dado binário neste tipo para não precisar de casts.
 */
export type Bytes = Uint8Array<ArrayBuffer>;

export function utf8Encode(text: string): Bytes {
  return new Uint8Array(new TextEncoder().encode(text));
}

export function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function fromBase64(b64: string): Bytes {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/** Bytes aleatórios criptograficamente fortes (CSPRNG do browser). */
export function randomBytes(length: number): Bytes {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
