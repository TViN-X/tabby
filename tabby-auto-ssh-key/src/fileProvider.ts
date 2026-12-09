import { Injectable, Injector } from '@angular/core'
import { FileProvider, VaultService } from 'tabby-core'
import { AutoSSHKeyService } from './services/autoSshKey.service'

@Injectable()
export class AutoSSHKeyFileProvider extends FileProvider {
    name = 'Auto SSH Key (Vault)'

    constructor (
        private injector: Injector,
    ) {
        super()
    }

    async isAvailable (): Promise<boolean> {
        return this.injector.get(VaultService).isEnabled()
    }

    async selectAndStoreFile (description: string): Promise<string> {
        const uri = await this.injector.get(AutoSSHKeyService).selectOrCreateKeyViaSelector(description)
        if (!uri) {
            throw new Error('Cancelled')
        }
        return uri
    }

    async retrieveFile (_key: string): Promise<Buffer> {
        throw new Error('Handled by VaultFileProvider')
    }
}
