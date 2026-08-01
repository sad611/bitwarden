import {
  CryptoService,
  KdfParams,
  RegistrationBundle,
  RegistrationPayload,
} from './crypto.service';
import { fromBase64, toBase64 } from './encoding';

// Params leves só para o teste ser rápido — correção (round-trip, domain
// separation) independe do custo do Argon2.
const TEST_PARAMS: KdfParams = {
  type: 'argon2id',
  m: 8192,
  t: 2,
  p: 1,
  version: 19,
  hashLen: 32,
};

const PASSWORD = 'senha-mestra-de-teste-42!';
const EMAIL = 'alice@exemplo.com';

describe('CryptoService', () => {
  let crypto: CryptoService;

  beforeEach(() => {
    crypto = new CryptoService();
  });

  it('deriveMasterKey é determinística e produz 32 bytes', async () => {
    const salt = fromBase64('AAAAAAAAAAAAAAAAAAAAAA==');
    const a = await crypto.deriveMasterKey(PASSWORD, salt, TEST_PARAMS);
    const b = await crypto.deriveMasterKey(PASSWORD, salt, TEST_PARAMS);
    expect(a.length).toBe(32);
    expect(toBase64(a)).toBe(toBase64(b));
  });

  it('stretch key e auth key são DIFERENTES (domain separation)', async () => {
    const salt = fromBase64('EjRWeBI0VngSNFZ4EjRWeA==');
    const mk = await crypto.deriveMasterKey(PASSWORD, salt, TEST_PARAMS);
    const stretch = await crypto.deriveStretchKey(mk);
    const auth = await crypto.deriveAuthKey(mk);
    expect(stretch.length).toBe(32);
    expect(auth.length).toBe(32);
    expect(toBase64(stretch)).not.toBe(toBase64(auth));
  });

  it('wrap seguido de unwrap recupera a symmetric key', async () => {
    const symKey = crypto.generateSymmetricKeyBytes();
    const stretch = crypto.generateSymmetricKeyBytes(); // 32 bytes quaisquer
    const { protectedKey, iv } = await crypto.wrapSymmetricKey(symKey, stretch);
    const recovered = await crypto.unwrapSymmetricKey(protectedKey, iv, stretch);
    expect(toBase64(recovered)).toBe(toBase64(symKey));
  });

  it('unwrap com a stretch key errada falha (senha mestra incorreta)', async () => {
    const symKey = crypto.generateSymmetricKeyBytes();
    const right = crypto.generateSymmetricKeyBytes();
    const wrong = crypto.generateSymmetricKeyBytes();
    const { protectedKey, iv } = await crypto.wrapSymmetricKey(symKey, right);
    await expectAsync(
      crypto.unwrapSymmetricKey(protectedKey, iv, wrong),
    ).toBeRejected();
  });

  it('encryptItem/decryptItem faz ida-e-volta; IV único; blob diferente', async () => {
    const symKey = await crypto.importSymmetricKey(
      crypto.generateSymmetricKeyBytes(),
    );
    const item = { titulo: 'E-mail', senha: 'p@ss w0rd', tipo: 'login' };
    const a = await crypto.encryptItem(item, symKey);
    const b = await crypto.encryptItem(item, symKey);

    expect(a.iv).not.toBe(b.iv); // IV único por operação
    expect(a.encrypted_blob).not.toBe(b.encrypted_blob); // não determinístico

    const back = await crypto.decryptItem<typeof item>(
      a.encrypted_blob,
      a.iv,
      symKey,
    );
    expect(back).toEqual(item);
  });

  it('blob adulterado é rejeitado (integridade do GCM)', async () => {
    const symKey = await crypto.importSymmetricKey(
      crypto.generateSymmetricKeyBytes(),
    );
    const { encrypted_blob, iv } = await crypto.encryptItem({ x: 1 }, symKey);
    const bytes = fromBase64(encrypted_blob);
    bytes[0] ^= 0xff; // flip de um byte
    await expectAsync(
      crypto.decryptItem(toBase64(bytes), iv, symKey),
    ).toBeRejected();
  });

  it('cadastro -> login recupera a MESMA symmetric key', async () => {
    const bundle = await crypto.buildRegistration(EMAIL, PASSWORD, TEST_PARAMS);
    const p = bundle.payload;

    // servidor "guardou" p; usuário faz login e re-deriva
    const { masterKey } = await crypto.deriveForLogin(
      PASSWORD,
      p.kdf_salt,
      p.kdf_params,
    );
    const sessionKey = await crypto.unlockSession(
      masterKey,
      p.protected_symmetric_key,
      p.symmetric_key_iv,
    );

    // cifrado com a chave do cadastro, decifrado com a chave destravada no login
    const enc = await crypto.encryptItem({ senha: 'topo-secreto' }, bundle.symmetricKey);
    const dec = await crypto.decryptItem<{ senha: string }>(
      enc.encrypted_blob,
      enc.iv,
      sessionKey,
    );
    expect(dec.senha).toBe('topo-secreto');
  });

  it('login com senha errada NÃO destrava o cofre', async () => {
    const bundle = await crypto.buildRegistration(EMAIL, PASSWORD, TEST_PARAMS);
    const p = bundle.payload;
    const { masterKey } = await crypto.deriveForLogin(
      'senha-errada',
      p.kdf_salt,
      p.kdf_params,
    );
    await expectAsync(
      crypto.unlockSession(masterKey, p.protected_symmetric_key, p.symmetric_key_iv),
    ).toBeRejected();
  });

  describe('PROVA zero-knowledge do payload de cadastro', () => {
    let payload: RegistrationPayload;

    beforeEach(async () => {
      const bundle = await crypto.buildRegistration(EMAIL, PASSWORD, TEST_PARAMS);
      payload = bundle.payload;
    });

    it('envia SÓ os campos permitidos, nada de plaintext/master key', () => {
      expect(Object.keys(payload).sort()).toEqual(
        [
          'auth_hash',
          'email',
          'kdf_params',
          'kdf_salt',
          'protected_symmetric_key',
          'symmetric_key_iv',
          'public_enc_key',
          'public_sig_key',
          'protected_private_bundle',
          'private_bundle_iv',
        ].sort(),
      );
    });

    it('nenhum valor do payload contém a master password', () => {
      const serialized = JSON.stringify(payload);
      expect(serialized.includes(PASSWORD)).toBeFalse();
    });

    it('auth_hash e a symmetric key protegida são derivados distintos', () => {
      expect(payload.auth_hash).not.toBe(payload.protected_symmetric_key);
    });

    it('o auth_hash enviado NÃO consegue desembrulhar a symmetric key', async () => {
      // Um servidor malicioso tem o auth_hash (via login) e o blob protegido.
      // Tentar usar o auth_hash como stretch key deve FALHAR.
      const authKeyBytes = fromBase64(payload.auth_hash);
      await expectAsync(
        crypto.unwrapSymmetricKey(
          fromBase64(payload.protected_symmetric_key),
          fromBase64(payload.symmetric_key_iv),
          authKeyBytes,
        ),
      ).toBeRejected();
    });
  });

  describe('compartilhamento assimétrico', () => {
    let alice: RegistrationBundle;
    let bob: RegistrationBundle;
    const ALICE = 'alice@x.com';
    const BOB = 'bob@x.com';
    const ALICE_PW = 'senha-da-alice-forte-1';

    beforeAll(async () => {
      const c = new CryptoService();
      alice = await c.buildRegistration(ALICE, ALICE_PW, TEST_PARAMS);
      bob = await c.buildRegistration(BOB, 'senha-do-bob-forte-2', TEST_PARAMS);
    });

    it('Alice compartilha; Bob abre e a assinatura confere', async () => {
      const item = { titulo: 'Netflix', senha: 'n3tFl!x-share' };
      const cg = await crypto.createShare(
        item,
        bob.payload.public_enc_key,
        alice.sigPrivateKey,
        ALICE,
        BOB,
      );
      const opened = await crypto.openShare<typeof item>(
        { ...cg, from_email: ALICE, to_email: BOB },
        alice.payload.public_sig_key,
        bob.encPrivateKey,
      );
      expect(opened.verified).toBeTrue();
      expect(opened.plain).toEqual(item);
    });

    it('só o destinatário certo (chave privada) consegue abrir', async () => {
      const cg = await crypto.createShare(
        { senha: 'x' },
        bob.payload.public_enc_key,
        alice.sigPrivateKey,
        ALICE,
        BOB,
      );
      // Alice (remetente, destinatário errado) tenta abrir com a própria privada → falha
      await expectAsync(
        crypto.openShare(
          { ...cg, from_email: ALICE, to_email: BOB },
          alice.payload.public_sig_key,
          alice.encPrivateKey,
        ),
      ).toBeRejected();
    });

    it('assinatura de remetente errado NÃO verifica (anti-forja)', async () => {
      const cg = await crypto.createShare(
        { senha: 'y' },
        bob.payload.public_enc_key,
        alice.sigPrivateKey,
        ALICE,
        BOB,
      );
      // verifica com a chave de assinatura pública ERRADA (do próprio Bob)
      const opened = await crypto.openShare(
        { ...cg, from_email: ALICE, to_email: BOB },
        bob.payload.public_sig_key,
        bob.encPrivateKey,
      );
      expect(opened.verified).toBeFalse();
    });

    it('login recupera as chaves privadas que casam com as públicas', async () => {
      const { masterKey } = await crypto.deriveForLogin(
        ALICE_PW,
        alice.payload.kdf_salt,
        alice.payload.kdf_params,
      );
      const symKey = await crypto.unlockSession(
        masterKey,
        alice.payload.protected_symmetric_key,
        alice.payload.symmetric_key_iv,
      );
      const { sigPrivateKey } = await crypto.decryptPrivateKeys(
        symKey,
        alice.payload.protected_private_bundle,
        alice.payload.private_bundle_iv,
      );
      // assina com a privada recuperada no login e verifica com a pública da Alice
      const cg = await crypto.createShare(
        { senha: 'z' },
        bob.payload.public_enc_key,
        sigPrivateKey,
        ALICE,
        BOB,
      );
      const opened = await crypto.openShare(
        { ...cg, from_email: ALICE, to_email: BOB },
        alice.payload.public_sig_key,
        bob.encPrivateKey,
      );
      expect(opened.verified).toBeTrue();
    });
  });
});
