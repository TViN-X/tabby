import { Injectable } from '@angular/core'
import { NotificationsService, VaultService } from 'tabby-core'

const VNC_VAULT_TYPE = 'vnc:password'

@Injectable({ providedIn: 'root' })
export class VNCPasswordService {
    constructor (
        private vault: VaultService,
        private notifications: NotificationsService,
    ) { }

    isVaultEnabled (): boolean {
        return this.vault.isEnabled()
    }

    async loadPassword (host: string, port = 5900): Promise<string | null> {
        if (!this.vault.isEnabled()) {
            return null
        }
        try {
            const secret = await this.vault.getSecret(VNC_VAULT_TYPE, { host, port })
            return secret?.value ?? null
        } catch (err: any) {
            if (String(err?.message || err).includes('Vault unlock cancelled')) {
                return null
            }
            throw err
        }
    }

    async savePassword (host: string, port: number, password: string): Promise<boolean> {
        if (!this.vault.isEnabled()) {
            this.notifications.error(
                'Tabby Vault отключён',
                'Включите Tabby Vault в настройках, чтобы сохранять VNC-пароли.',
            )
            return false
        }
        try {
            await this.vault.addSecret({
                type: VNC_VAULT_TYPE,
                key: {
                    host,
                    port,
                    description: `VNC ${host}:${port}`,
                },
                value: password,
            })
            return true
        } catch (err: any) {
            if (String(err?.message || err).includes('Vault unlock cancelled')) {
                return false
            }
            throw err
        }
    }

    async deletePassword (host: string, port = 5900): Promise<void> {
        if (!this.vault.isEnabled()) {
            return
        }
        await this.vault.removeSecret(VNC_VAULT_TYPE, { host, port })
    }
}
