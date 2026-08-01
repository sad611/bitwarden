import { KdfParams } from './crypto.service';

/** Item do cofre como o servidor devolve (sempre cifrado). */
export interface VaultItemDto {
  id: number;
  tipo: string;
  encrypted_blob: string; // base64
  iv: string; // base64
  created_at: string;
  updated_at: string;
}

/** Plaintext de um item — só existe no cliente, depois de decifrar. */
export interface VaultItemPlain {
  titulo: string;
  senha: string;
  usuario?: string;
  url?: string;
  nota?: string;
}

/** Chaves públicas de um destinatário (para compartilhar com ele). */
export interface RecipientPublicKeys {
  email: string;
  public_enc_key: string;
  public_sig_key: string;
}

/** Um share recebido (o servidor só faz relay destes campos). */
export interface IncomingShare {
  id: number;
  from_email: string;
  from_public_sig_key: string;
  from_public_enc_key: string;
  encrypted_blob: string;
  iv: string;
  wrapped_key: string;
  signature: string;
  status: string;
  created_at: string;
}

/** Um share que eu enviei (metadados; conteúdo é opaco para o servidor). */
export interface OutgoingShare {
  id: number;
  to_email: string;
  status: string;
  created_at: string;
}

/** Resposta do endpoint de auditoria (Etapa 6): a visão crua do servidor. */
export interface ServerView {
  note: string;
  user: {
    email: string;
    kdf_salt: string;
    kdf_params: KdfParams;
    auth_hash: string;
    protected_symmetric_key: string;
    protected_symmetric_key_hex: string;
    symmetric_key_iv: string;
    created_at: string;
  };
  vault_items: Array<{
    id: number;
    tipo: string;
    encrypted_blob: string;
    encrypted_blob_hex: string;
    byte_length: number;
    iv: string;
    iv_hex: string;
    created_at: string;
    updated_at: string;
  }>;
}
