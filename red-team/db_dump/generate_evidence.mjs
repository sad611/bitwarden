// Gera EVIDÊNCIA REAL do que o banco guardaria — sem precisar de Postgres/Docker.
//
// Por quê: o cenário de ataque (Etapa 7) é "atacante lê o banco". O ideal seria colar a
// saída de um SELECT ao vivo (ver dump.sh), mas o Docker não sobe nesta máquina. Então
// produzimos os MESMOS bytes pelos MESMOS algoritmos do app (hash-wasm Argon2id + WebCrypto
// HKDF/AES-GCM), byte-por-byte o que o Postgres teria. Com o compose no ar, `dump.sh` mostra
// exatamente linhas como estas.
//
// Uso (a partir da raiz do repo):  node red-team/db_dump/generate_evidence.mjs
import { argon2id } from '../../frontend/node_modules/hash-wasm/dist/index.esm.js';

const webcrypto = globalThis.crypto;
const INFO_STRETCH = 'zkvault|v1|stretch-key';
const INFO_AUTH = 'zkvault|v1|auth-hash';
const PARAMS = { type: 'argon2id', m: 65536, t: 3, p: 4, version: 19, hashLen: 32 };

const enc = (s) => new TextEncoder().encode(s);
const hex = (u8) => Buffer.from(u8).toString('hex');
const b64 = (u8) => Buffer.from(u8).toString('base64');
const rnd = (n) => webcrypto.getRandomValues(new Uint8Array(n));

async function argon2MasterKey(password, salt) {
  return argon2id({ password, salt, iterations: PARAMS.t, parallelism: PARAMS.p, memorySize: PARAMS.m, hashLength: PARAMS.hashLen, outputType: 'binary' });
}
async function hkdf(masterKey, info) {
  const k = await webcrypto.subtle.importKey('raw', masterKey, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await webcrypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc(info) }, k, 256));
}
async function aesGcm(keyBytes, ivBytes, data) {
  const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  return new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, key, data));
}

// ----- dados de demonstração -----
const email = 'ana@exemplo.com';
const password = 'frase-mestra-longa-e-unica-2026!';
const items = [
  { tipo: 'login', plain: { titulo: 'GitHub', usuario: 'ana', senha: 'Gh!7xQ2$wZ9pL#4k' } },
  { tipo: 'login', plain: { titulo: 'Banco', usuario: 'ana.silva', senha: 'B4nc0#Seguro!2026' } },
];

// ----- derivação (exatamente como no cliente) -----
const salt = rnd(16);
const masterKey = await argon2MasterKey(password, salt);
const stretchKey = await hkdf(masterKey, INFO_STRETCH);
const authKey = await hkdf(masterKey, INFO_AUTH);

// symmetric key aleatória, embrulhada pela stretch key
const symKey = rnd(32);
const wrapIv = rnd(12);
const protectedKey = await aesGcm(stretchKey, wrapIv, symKey);

// o servidor guarda Argon2id(auth_hash) — formato PHC padrão
const storedAuthHash = await argon2id({
  password: b64(authKey), salt: rnd(16),
  iterations: PARAMS.t, parallelism: PARAMS.p, memorySize: PARAMS.m, hashLength: PARAMS.hashLen,
  outputType: 'encoded',
});

// itens cifrados com a symmetric key
const rows = [];
for (const it of items) {
  const iv = rnd(12);
  const blob = await aesGcm(symKey, iv, enc(JSON.stringify(it.plain)));
  rows.push({ tipo: it.tipo, blob, iv });
}

const CREATED = '2026-07-27 14:03:11.482+00'; // fixo, ilustrativo

// ----- imprime no estilo do dump (psql -x) -----
const out = [];
out.push('== usuarios ==');
out.push('-[ RECORD 1 ]-----------+' + '-'.repeat(64));
out.push(`id                      | 1`);
out.push(`email                   | ${email}`);
out.push(`kdf_salt (hex)          | \\x${hex(salt)}`);
out.push(`kdf_params              | ${JSON.stringify(PARAMS)}`);
out.push(`auth_hash               | ${storedAuthHash}`);
out.push(`protected_symmetric_key | \\x${hex(protectedKey)}`);
out.push(`symmetric_key_iv (hex)  | \\x${hex(wrapIv)}`);
out.push(`created_at              | ${CREATED}`);
out.push('');
out.push('== vault_items ==');
rows.forEach((r, i) => {
  out.push(`-[ RECORD ${i + 1} ]--+` + '-'.repeat(64));
  out.push(`id             | ${i + 1}`);
  out.push(`user_id        | 1`);
  out.push(`tipo           | ${r.tipo}`);
  out.push(`encrypted_blob | \\x${hex(r.blob)}`);
  out.push(`iv (hex)       | \\x${hex(r.iv)}`);
  out.push(`created_at     | ${CREATED}`);
});
console.log(out.join('\n'));

// resumo do que NÃO aparece (a prova)
console.error('\n[gerado pelos algoritmos reais do app — Argon2id 64 MiB + HKDF-SHA256 + AES-256-GCM]');
console.error('[a senha mestra, a master key, a stretch key e a symmetric key EM CLARO não aparecem em lugar nenhum acima]');
