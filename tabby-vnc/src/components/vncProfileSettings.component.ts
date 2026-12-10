import { Component, OnInit } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { NotificationsService, PartialProfile, ProfilesService, ProfileSettingsComponent, PromptModalComponent } from 'tabby-core'
import { VNCProfile } from '../api'
import { VNCDeployService } from '../services/vncDeploy.service'
import { VNCPasswordService } from '../services/vncPassword.service'
import { VNCDeployModalComponent } from './vncDeployModal.component'

@Component({
    selector: 'vnc-profile-settings',
    template: require('./vncProfileSettings.component.html'),
    styles: [require('./vncProfileSettings.component.css')],
})
export class VNCProfileSettingsComponent implements ProfileSettingsComponent<VNCProfile>, OnInit {
    profile!: VNCProfile
    sshProfiles: PartialProfile<any>[] = []
    hasSavedPassword = false
    readonly resolutionOptions = [
        { value: 'auto', label: 'Авто (размер удалённого экрана)' },
        { value: 'fit', label: 'По окну (растянуть)' },
        { value: '1920x1080', label: '1920×1080' },
        { value: '1600x900', label: '1600×900' },
        { value: '1366x768', label: '1366×768' },
        { value: '1280x720', label: '1280×720' },
        { value: '1024x768', label: '1024×768' },
    ]

    constructor (
        private profilesService: ProfilesService,
        private passwordService: VNCPasswordService,
        private deployService: VNCDeployService,
        private notifications: NotificationsService,
        private ngbModal: NgbModal,
    ) { }

    async ngOnInit (): Promise<void> {
        const all = await this.profilesService.getProfiles({ includeBuiltin: false })
        this.sshProfiles = all.filter(p => p.type === 'ssh')
        if (this.profile?.options?.host) {
            const pw = await this.passwordService.loadPassword(
                this.profile.options.host,
                this.profile.options.port || 5900,
            )
            this.hasSavedPassword = pw != null
        }
    }

    async setPassword (): Promise<void> {
        const modal = this.ngbModal.open(PromptModalComponent)
        modal.componentInstance.prompt = `VNC-пароль для ${this.profile.options.host}:${this.profile.options.port || 5900}`
        modal.componentInstance.password = true
        const res = await modal.result.catch(() => null)
        if (typeof res?.value === 'string' && res.value.length > 0) {
            const saved = await this.passwordService.savePassword(
                this.profile.options.host,
                this.profile.options.port || 5900,
                res.value,
            )
            this.hasSavedPassword = saved
        }
    }

    async clearPassword (): Promise<void> {
        await this.passwordService.deletePassword(
            this.profile.options.host,
            this.profile.options.port || 5900,
        )
        this.hasSavedPassword = false
    }

    openInstallerFolder (): void {
        if (!this.deployService.openBundledInstallerFolder()) {
            this.notifications.error('Локальный установщик VNC не найден в папке плагина')
        }
    }

    openDeployModal (): void {
        const modal = this.ngbModal.open(VNCDeployModalComponent, { size: 'lg' })
        modal.componentInstance.host = this.profile.options.host || ''
        modal.componentInstance.port = this.profile.options.port || 5900
        modal.componentInstance.winAdminUser = this.profile.options.winAdminUser || ''
        modal.componentInstance.sshTunnelProfileId = this.profile.options.sshTunnelProfileId || null
        modal.result.then(res => {
            if (res?.installed) {
                this.hasSavedPassword = true
            }
        }).catch(() => null)
    }
}
