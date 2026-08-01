CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- usuarios
-- ----------------------------------------------------------------------------
CREATE TABLE usuarios (
    id                       BIGSERIAL   PRIMARY KEY,

    email                    TEXT        NOT NULL UNIQUE,

    kdf_salt                 BYTEA       NOT NULL,

    kdf_params               JSONB       NOT NULL,

    auth_hash                TEXT        NOT NULL,

    protected_symmetric_key  BYTEA       NOT NULL,

    -- IV (12 bytes) usado no wrap da symmetric key acima. Não é segredo.
    symmetric_key_iv         BYTEA       NOT NULL,

    -- Compartilhamento assimétrico. Chaves PÚBLICAS em claro (não são segredo);
    -- as privadas (RSA-OAEP + RSA-PSS) vêm cifradas com a symmetric key no
    -- protected_private_bundle — inúteis sem a master password.
    public_enc_key           BYTEA       NOT NULL,
    public_sig_key           BYTEA       NOT NULL,
    protected_private_bundle BYTEA       NOT NULL,
    private_bundle_iv        BYTEA       NOT NULL,

    created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE vault_items (
    id              BIGSERIAL   PRIMARY KEY,

    user_id         BIGINT      NOT NULL
                                REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo            TEXT        NOT NULL DEFAULT 'login',

    encrypted_blob  BYTEA       NOT NULL,

    -- IV único por item (12 bytes), gerado no cliente. Nunca reutilizado.
    iv              BYTEA       NOT NULL,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT tipo_valido CHECK (tipo IN ('login', 'nota', 'cartao', 'outro'))
);

CREATE INDEX idx_vault_items_user ON vault_items (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_vault_items_touch
    BEFORE UPDATE ON vault_items
    FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ----------------------------------------------------------------------------
-- shared_items — itens compartilhados entre usuários (relay zero-knowledge).
--
-- O servidor só guarda blobs: o item cifrado com uma itemKey aleatória, essa
-- itemKey embrulhada com a chave PÚBLICA do DESTINATÁRIO, e a assinatura do
-- REMETENTE. Nada em claro; o servidor não consegue abrir nem forjar um share.
-- ----------------------------------------------------------------------------
CREATE TABLE shared_items (
    id             BIGSERIAL   PRIMARY KEY,
    from_user_id   BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    to_user_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,

    -- item cifrado com AES-256-GCM sob uma itemKey aleatória, gerada no cliente.
    encrypted_blob BYTEA       NOT NULL,
    iv             BYTEA       NOT NULL,

    -- itemKey embrulhada com a chave pública (RSA-OAEP) do destinatário.
    wrapped_key    BYTEA       NOT NULL,

    -- assinatura RSA-PSS do remetente sobre (blob, iv, wrapped_key, from, to).
    signature      BYTEA       NOT NULL,

    status         TEXT        NOT NULL DEFAULT 'pending',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT status_valido CHECK (status IN ('pending', 'accepted', 'rejected'))
);

CREATE INDEX idx_shared_items_to ON shared_items (to_user_id, status, created_at DESC);
CREATE INDEX idx_shared_items_from ON shared_items (from_user_id, created_at DESC);
