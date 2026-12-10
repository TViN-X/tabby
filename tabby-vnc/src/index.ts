import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { NgbModule } from '@ng-bootstrap/ng-bootstrap'
import TabbyCoreModule, { ProfileProvider } from 'tabby-core'

import { VNCProfilesService } from './profiles'
import { VNCPasswordService } from './services/vncPassword.service'
import { VNCBridgeService } from './services/vncBridge.service'
import { VNCDeployService } from './services/vncDeploy.service'
import { VNCFileTransferService } from './services/vncFileTransfer.service'
import { VNCTabComponent } from './components/vncTab.component'
import { VNCProfileSettingsComponent } from './components/vncProfileSettings.component'
import { VNCDeployModalComponent } from './components/vncDeployModal.component'
import { VNCFilesModalComponent } from './components/vncFilesModal.component'

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        NgbModule,
        TabbyCoreModule,
    ],
    declarations: [
        VNCTabComponent,
        VNCProfileSettingsComponent,
        VNCDeployModalComponent,
        VNCFilesModalComponent,
    ],
    providers: [
        { provide: ProfileProvider, useExisting: VNCProfilesService, multi: true },
        VNCProfilesService,
        VNCPasswordService,
        VNCBridgeService,
        VNCDeployService,
        VNCFileTransferService,
    ],
})
export default class VNCModule { }

export {
    buildUltraVncInstallScript,
    buildOneShotPowerShellCommand,
    buildLinuxX11VncScript,
} from './vncDeployScripts'
