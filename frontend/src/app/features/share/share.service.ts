import { inject, Injectable } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { CryptoService } from '../../core/crypto.service';
import {
  IncomingShare,
  RecipientPublicKeys,
  VaultItemPlain,
} from '../../core/models';
import { SessionService } from '../../core/session.service';
import { VaultService } from '../vault/vault.service';

export interface RecipientInfo {
  keys: RecipientPublicKeys;
  fingerprint: string;
}

/** Um share recebido, já aberto (verificado + decifrado) no cliente. */
export interface IncomingShareView {
  id: number;
  fromEmail: string;
  fingerprint: string;
  plain: VaultItemPlain | null;
  verified: boolean;
  error: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly api = inject(ApiService);
  private readonly crypto = inject(CryptoService);
  private readonly session = inject(SessionService);
  private readonly vault = inject(VaultService);

  /** Busca as chaves públicas do destinatário + o fingerprint para conferência. */
  async lookupRecipient(email: string): Promise<RecipientInfo> {
    const keys = await this.api.getPublicKeys(email.trim().toLowerCase());
    const fingerprint = await this.crypto.fingerprint(
      keys.public_enc_key,
      keys.public_sig_key,
    );
    return { keys, fingerprint };
  }

  /** Cifra o item para o destinatário, assina e envia. */
  async shareItem(recipient: RecipientPublicKeys, plain: VaultItemPlain): Promise<void> {
    const sigPriv = this.session.sigPrivateKey();
    const fromEmail = this.session.email();
    if (!sigPriv || !fromEmail) throw new Error('Sessão travada.');
    const cg = await this.crypto.createShare(
      plain,
      recipient.public_enc_key,
      sigPriv,
      fromEmail,
      recipient.email,
    );
    await this.api.createShare(recipient.email, cg);
  }

  /** Lista shares recebidos, abrindo (verificando + decifrando) cada um. */
  async listIncoming(): Promise<IncomingShareView[]> {
    const { shares } = await this.api.incomingShares();
    const encPriv = this.session.encPrivateKey();
    const me = this.session.email();
    if (!encPriv || !me) throw new Error('Sessão travada.');
    return Promise.all(shares.map((s) => this.openOne(s, encPriv, me)));
  }

  private async openOne(
    s: IncomingShare,
    encPriv: CryptoKey,
    me: string,
  ): Promise<IncomingShareView> {
    const fingerprint = await this.crypto.fingerprint(
      s.from_public_enc_key,
      s.from_public_sig_key,
    );
    const base = {
      id: s.id,
      fromEmail: s.from_email,
      fingerprint,
      createdAt: s.created_at,
    };
    try {
      const { plain, verified } = await this.crypto.openShare<VaultItemPlain>(
        {
          encrypted_blob: s.encrypted_blob,
          iv: s.iv,
          wrapped_key: s.wrapped_key,
          signature: s.signature,
          from_email: s.from_email,
          to_email: me,
        },
        s.from_public_sig_key,
        encPriv,
      );
      return { ...base, plain, verified, error: null };
    } catch {
      return {
        ...base,
        plain: null,
        verified: false,
        error: 'Não foi possível abrir este compartilhamento.',
      };
    }
  }

  /** Aceitar: re-cifra o item no PRÓPRIO cofre e marca o share como aceito. */
  async accept(view: IncomingShareView): Promise<void> {
    if (!view.plain) throw new Error('Nada para aceitar.');
    await this.vault.addItem(view.plain, 'login');
    await this.api.setShareStatus(view.id, 'accept');
  }

  async reject(view: IncomingShareView): Promise<void> {
    await this.api.setShareStatus(view.id, 'reject');
  }
}
