import { Injectable, Type } from '@angular/core'
import { SettingsTabProvider } from 'tabby-settings'
import { AutoSSHKeySettingsTabComponent } from './components/autoSshKeySettingsTab.component'

@Injectable()
export class AutoSSHKeySettingsTabProvider extends SettingsTabProvider {
    id = 'auto-ssh-key'
    icon = 'key'
    title = 'Auto SSH Key'

    getComponentType (): Type<any> {
        return AutoSSHKeySettingsTabComponent
    }
}
