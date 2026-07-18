-- ============================================================================
-- Cofre — schema do PostgreSQL (ETAPA 1)
--
-- Princípio: ZERO plaintext. Nenhuma coluna guarda senha, título, master key
-- ou symmetric key em claro. O servidor só armazena derivados one-way e blobs
-- já cifrados no cliente. Cada campo abaixo existe por um motivo explícito.
-- Ver CRYPTO.md para o modelo completo de derivação de chaves.
-- ============================================================================

-- gen_random_uuid() vem da pgcrypto (usamos BIGSERIAL aqui, mas deixamos a
-- extensão disponível caso se queira migrar para UUID no futuro).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- usuarios
-- ----------------------------------------------------------------------------
CREATE TABLE usuarios (
    id                       BIGSERIAL   PRIMARY KEY,

    -- Identificador de login. Único. Não é segredo, mas é dado pessoal.
    email                    TEXT        NOT NULL UNIQUE,

    -- Salt do KDF (Argon2id) do usuário, gerado ALEATORIAMENTE no cliente no
    -- cadastro. Não é segredo (é preciso para rederivar a master key no login),
    -- por isso o prelogin pode devolvê-lo. bytea = 16 bytes.
    kdf_salt                 BYTEA       NOT NULL,

    -- Parâmetros do Argon2id do cliente (m, t, p, versão, hashLen). Guardados
    -- por usuário para permitir aumentar o custo no futuro sem quebrar contas
    -- antigas. jsonb para consultar/versão.
    kdf_params               JSONB       NOT NULL,

    -- Argon2id(auth_hash_do_cliente), no formato PHC ($argon2id$v=19$...).
    -- O cliente NUNCA envia a master key: envia um auth_hash derivado (HKDF com
    -- contexto próprio) e o servidor guarda ESTE Argon2id em cima dele. One-way:
    -- um dump não revela nem a senha nem a chave. Usado no login com verificação
    -- em tempo constante.
    auth_hash                TEXT        NOT NULL,

    -- A SYMMETRIC KEY do usuário, cifrada com a STRETCH KEY (derivada da master
    -- key). É "protegida": inútil sem a master password. O servidor a guarda e a
    -- devolve no login para o cliente DESEMBRULHAR localmente. bytea (ciphertext
    -- AES-GCM || tag).
    protected_symmetric_key  BYTEA       NOT NULL,

    -- IV (12 bytes) usado no wrap da symmetric key acima. Não é segredo.
    symmetric_key_iv         BYTEA       NOT NULL,

    created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nota: NÃO existe coluna "master_key", "senha", "password" nem "plaintext".
-- Isso é proposital e é o coração do modelo zero-knowledge.

-- ----------------------------------------------------------------------------
-- vault_items
-- ----------------------------------------------------------------------------
CREATE TABLE vault_items (
    id              BIGSERIAL   PRIMARY KEY,

    user_id         BIGINT      NOT NULL
                                REFERENCES usuarios(id) ON DELETE CASCADE,

    -- Rótulo NÃO sensível do tipo de item (login/nota/cartao/outro). Serve só
    -- para a UI agrupar/ícones. O conteúdo real (título, senha) está no blob.
    tipo            TEXT        NOT NULL DEFAULT 'login',

    -- O item inteiro, cifrado com AES-256-GCM usando a SYMMETRIC KEY do usuário.
    -- Formato: ciphertext || tag(16 bytes). O servidor não tem a chave, então
    -- isto é opaco para ele. É o "blob" que a banca vê como ilegível na Etapa 6.
    encrypted_blob  BYTEA       NOT NULL,

    -- IV único por item (12 bytes), gerado no cliente. Nunca reutilizado.
    iv              BYTEA       NOT NULL,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT tipo_valido CHECK (tipo IN ('login', 'nota', 'cartao', 'outro'))
);

CREATE INDEX idx_vault_items_user ON vault_items (user_id, created_at DESC);

-- Mantém updated_at coerente em UPDATEs (edição de item fica para o futuro, mas
-- o gatilho já deixa o schema pronto e honesto).
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_vault_items_touch
    BEFORE UPDATE ON vault_items
    FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
