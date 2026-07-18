import { inject, Injectable, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { CryptoService } from '../../core/crypto.service';
import { VaultItemDto, VaultItemPlain } from '../../core/models';
import { SessionService } from '../../core/session.service';

/** Um item do cofre com seu estado de UI (cifrado por padrão; decifra ao revelar). */
export class VaultEntry {
  /** true = desclassificado nesta sessão (roda a animação de revelação). */
  readonly revealed = signal(false);
  /** Plaintext — só existe depois que o usuário autoriza a decifragem. */
  readonly plain = signal<VaultItemPlain | null>(null);
  readonly working = signal(false);

  constructor(public readonly dto: VaultItemDto) {}
}

@Injectable({ providedIn: 'root' })
export class VaultService {
  private readonly api = inject(ApiService);
  private readonly crypto = inject(CryptoService);
  private readonly session = inject(SessionService);

  readonly entries = signal<VaultEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.api.listVault();
      this.entries.set(res.items.map((dto) => new VaultEntry(dto)));
    } catch {
      this.error.set('Não foi possível carregar o cofre. Tente recarregar.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Cifra o item no cliente e o salva. Prepend na lista, em estado travado. */
  async addItem(plain: VaultItemPlain, tipo = 'login'): Promise<void> {
    const key = this.requireKey();
    const { encrypted_blob, iv } = await this.crypto.encryptItem(plain, key);
    const res = await this.api.createVaultItem({ tipo, encrypted_blob, iv });
    this.entries.update((list) => [new VaultEntry(res.item), ...list]);
  }

  /** Desclassifica: decifra o blob e dispara a revelação. Lança se o tag GCM falhar. */
  async reveal(entry: VaultEntry): Promise<void> {
    if (entry.revealed()) return;
    entry.working.set(true);
    try {
      const key = this.requireKey();
      const plain = await this.crypto.decryptItem<VaultItemPlain>(
        entry.dto.encrypted_blob,
        entry.dto.iv,
        key,
      );
      entry.plain.set(plain);
      entry.revealed.set(true);
    } finally {
      entry.working.set(false);
    }
  }

  /** Re-redige: descarta o plaintext e volta ao estado cifrado. */
  relock(entry: VaultEntry): void {
    entry.revealed.set(false);
    entry.plain.set(null);
  }

  private requireKey(): CryptoKey {
    const key = this.session.symmetricKey();
    if (!key) throw new Error('Cofre travado.');
    return key;
  }
}
