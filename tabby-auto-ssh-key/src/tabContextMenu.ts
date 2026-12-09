import { Injectable } from '@angular/core'
import { BaseTabComponent, MenuItemOptions, TabContextMenuItemProvider } from 'tabby-core'
import { SSHTabComponent } from 'tabby-ssh'
import { AutoSSHKeyService } from './services/autoSshKey.service'

@Injectable()
export class AutoSSHKeyContextMenu extends TabContextMenuItemProvider {
    weight = 20

    constructor (
        private autoSshKey: AutoSSHKeyService,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent): Promise<MenuItemOptions[]> {
        const sshTab = tab as SSHTabComponent
        if (sshTab?.profile?.type !== 'ssh' || !sshTab.sshSession?.open) {
            return []
        }

        return [
            {
                label: 'Отправить SSH-ключ на сервер',
                click: () => {
                    this.autoSshKey.deployKeyToTab(sshTab, { mode: 'manual-default' })
                },
            },
            {
                label: 'Создать отдельный SSH-ключ для этого сервера',
                click: () => {
                    this.autoSshKey.deployKeyToTab(sshTab, { mode: 'manual-dedicated' })
                },
            },
        ]
    }
}
