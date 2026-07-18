import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { KdfParams, RegistrationPayload } from './crypto.service';
import { ServerView, VaultItemDto } from './models';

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
}
