import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { KdfParams, RegistrationPayload, ShareCryptogram } from './crypto.service';
import {
  IncomingShare,
  OutgoingShare,
  RecipientPublicKeys,
  ServerView,
  VaultItemDto,
} from './models';

interface RegisterResponse {
  token: string;
  user: { id: number; email: string; created_at: string };
}
interface PreloginResponse {
  kdf_salt: string;
  kdf_params: KdfParams;
}
interface LoginResponse {
  token: string;
  protected_symmetric_key: string;
  symmetric_key_iv: string;
  protected_private_bundle: string;
  private_bundle_iv: string;
  kdf_salt: string;
  kdf_params: KdfParams;
}

/** Cliente HTTP fino da API. Só transporta o que o CryptoService produz. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  register(payload: RegistrationPayload): Promise<RegisterResponse> {
    return firstValueFrom(
      this.http.post<RegisterResponse>(`${this.base}/auth/register`, payload),
    );
  }

  prelogin(email: string): Promise<PreloginResponse> {
    return firstValueFrom(
      this.http.post<PreloginResponse>(`${this.base}/auth/prelogin`, { email }),
    );
  }

  login(email: string, authHash: string): Promise<LoginResponse> {
    return firstValueFrom(
      this.http.post<LoginResponse>(`${this.base}/auth/login`, {
        email,
        auth_hash: authHash,
      }),
    );
  }

  listVault(): Promise<{ items: VaultItemDto[] }> {
    return firstValueFrom(
      this.http.get<{ items: VaultItemDto[] }>(`${this.base}/vault`),
    );
  }

  createVaultItem(body: {
    tipo: string;
    encrypted_blob: string;
    iv: string;
  }): Promise<{ item: VaultItemDto }> {
    return firstValueFrom(
      this.http.post<{ item: VaultItemDto }>(`${this.base}/vault`, body),
    );
  }

  serverView(): Promise<ServerView> {
    return firstValueFrom(this.http.get<ServerView>(`${this.base}/audit/server-view`));
  }

  // --------------------------------------------------- Compartilhamento
  getPublicKeys(email: string): Promise<RecipientPublicKeys> {
    return firstValueFrom(
      this.http.get<RecipientPublicKeys>(
        `${this.base}/users/${encodeURIComponent(email)}/public-keys`,
      ),
    );
  }

  createShare(
    toEmail: string,
    cryptogram: ShareCryptogram,
  ): Promise<{ id: number }> {
    return firstValueFrom(
      this.http.post<{ id: number }>(`${this.base}/shares`, {
        to_email: toEmail,
        ...cryptogram,
      }),
    );
  }

  incomingShares(): Promise<{ shares: IncomingShare[] }> {
    return firstValueFrom(
      this.http.get<{ shares: IncomingShare[] }>(`${this.base}/shares/incoming`),
    );
  }

  outgoingShares(): Promise<{ shares: OutgoingShare[] }> {
    return firstValueFrom(
      this.http.get<{ shares: OutgoingShare[] }>(`${this.base}/shares/outgoing`),
    );
  }

  setShareStatus(id: number, action: 'accept' | 'reject'): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`${this.base}/shares/${id}/${action}`, {}),
    );
  }
}
