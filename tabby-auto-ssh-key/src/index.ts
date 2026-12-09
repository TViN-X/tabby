import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import TabbyCoreModule, { ConfigProvider, FileProvider, TabContextMenuItemProvider } from 'tabby-core'
import { SettingsTabProvider } from 'tabby-settings'

import { AutoSSHKeyConfigProvider } from './config'
import { AutoSSHKeyFileProvider } from './fileProvider'
import { AutoSSHKeyService } from './services/autoSshKey.service'
import { AutoSSHKeyUIIntegrationService } from './services/uiIntegration.service'
import { PluginI18nService } from './services/pluginI18n.service'
import { SidebarCollapseService } from './services/sidebarCollapse.service'
import { AutoSSHKeySettingsTabProvider } from './settings'
import { AutoSSHKeyContextMenu } from './tabContextMenu'
import { AutoSSHKeySettingsTabComponent } from './components/autoSshKeySettingsTab.component'

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        TabbyCoreModule,
    ],
    declarations: [
        AutoSSHKeySettingsTabComponent,
    ],
    providers: [
        { provide: ConfigProvider, useClass: AutoSSHKeyConfigProvider, multi: true },
        { provide: FileProvider, useClass: AutoSSHKeyFileProvider, multi: true },
        { provide: SettingsTabProvider, useClass: AutoSSHKeySettingsTabProvider, multi: true },
        { provide: TabContextMenuItemProvider, useClass: AutoSSHKeyContextMenu, multi: true },
        AutoSSHKeyService,
        AutoSSHKeyUIIntegrationService,
        PluginI18nService,
        SidebarCollapseService,
    ],
})
export default class AutoSSHKeyModule {
    constructor (
        autoSshKey: AutoSSHKeyService,
        uiIntegration: AutoSSHKeyUIIntegrationService,
        pluginI18n: PluginI18nService,
        sidebarCollapse: SidebarCollapseService,
    ) {
        autoSshKey.init()
        uiIntegration.init()
        pluginI18n.init()
        sidebarCollapse.init()
    }
}

export { AutoSSHKeyService, classifySSHAuthBadge } from './services/autoSshKey.service'
export { generateSSHKeyPair, generateEd25519KeyPair, generateRsa4096KeyPair, buildAuthorizedKeysCommand } from './sshKeygen'
