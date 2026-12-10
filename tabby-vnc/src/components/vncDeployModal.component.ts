import { Component, Input, OnInit } from '@angular/core'
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap'
import { NotificationsService, PartialProfile, ProfilesService } from 'tabby-core'
import { VNCDeployService } from '../services/vncDeploy.service'
import { VNCFileTransferService } from '../services/vncFileTransfer.service'
import { VNCPasswordService } from '../services/vncPassword.service'

@Component({
    selector: 'vnc-deploy-modal',
    template: require('./vncDeployModal.component.html'),
    styles: [require('./vncDeployModal.component.css')],
})
export class VNCDeployModalComponent implements OnInit {
    @Input() host = ''
    @Input() port = 5900
    @Input() winAdminUser = ''
    @Input() sshTunnelProfileId: string | null = null

    mode: 'winrm' | 'ssh' | 'oneshot' = 'winrm'
    vncPassword = ''
    showVncPassword = false
    adminPassword = ''
    installerUrl = ''
    targetOs: 'windows' | 'linux' = 'windows'
    selectedSshProfileId: string | null = null
    sshProfiles: PartialProfile<any>[] = []

    busy = false
    logOutput = ''
    oneShotCommand = ''
    bundledInstallerPath: string | null = null

    constructor (
        public activeModal: NgbActiveModal,
        private profilesService: ProfilesService,
        private deployService: VNCDeployService,
        private fileTransfer: VNCFileTransferService,
        private passwordService: VNCPasswordService,
        private notifications: NotificationsService,
    ) { }

    async ngOnInit (): Promise<void> {
        this.bundledInstallerPath = this.deployService.getBundledInstallerPath()
        const all = await this.profilesService.getProfiles({ includeBuiltin: false })
        this.sshProfiles = all.filter(p => p.type === 'ssh')
        if (this.sshTunnelProfileId) {
            this.selectedSshProfileId = this.sshTunnelProfileId
        } else if (this.sshProfiles.length > 0) {
            this.selectedSshProfileId = this.sshProfiles[0].id ?? null
        }
    }

    private async saveVncPasswordToVault (): Promise<void> {
        if (this.host && this.vncPassword) {
            await this.passwordService.savePassword(this.host, this.port || 5900, this.vncPassword)
        }
    }

    openInstallerFolder (): void {
        if (!this.deployService.openBundledInstallerFolder()) {
            this.notifications.error('Локальный установщик VNC не найден в папке плагина')
        }
    }

    generateOneShot (): void {
        if (!this.vncPassword) {
            this.notifications.error('Введите VNC-пароль')
            return
        }
        this.oneShotCommand = this.deployService.getOneShotCommand(
            this.vncPassword,
            this.port || 5900,
            this.installerUrl || undefined,
        )
    }

    async copyOneShot (): Promise<void> {
        if (!this.oneShotCommand) {
            this.generateOneShot()
        }
        if (!this.oneShotCommand) return
        navigator.clipboard?.writeText(this.oneShotCommand)
        await this.saveVncPasswordToVault()
        this.notifications.info('Команда скопирована', 'VNC-пароль сохранён в Tabby Vault.')
    }

    private splitInstallerInput (): { localInstallerPath?: string; installerUrl?: string } {
        const raw = this.installerUrl.trim()
        if (!raw) return {}
        if (/^https?:\/\//i.test(raw)) {
            return { installerUrl: raw }
        }
        return { localInstallerPath: raw }
    }

    async runWinRMDeploy (): Promise<void> {
        if (!this.host || !this.winAdminUser || !this.adminPassword || !this.vncPassword) {
            this.notifications.error('Заполните хост, учётные данные администратора и VNC-пароль')
            return
        }
        this.busy = true
        this.logOutput = 'Подключение по WinRM и установка UltraVNC...\n'
        const src = this.splitInstallerInput()
        try {
            await this.deployService.deployViaWinRM({
                host: this.host,
                adminUser: this.winAdminUser,
                adminPassword: this.adminPassword,
                vncPassword: this.vncPassword,
                port: this.port || 5900,
                localInstallerPath: src.localInstallerPath,
                installerUrl: src.installerUrl,
                onLog: line => {
                    this.logOutput += line
                },
            })
            await this.saveVncPasswordToVault()
            this.fileTransfer.setCachedCredentials(this.host, {
                user: this.winAdminUser,
                password: this.adminPassword,
            })
            this.notifications.info('UltraVNC установлен', 'Служба запущена, пароль сохранён в Tabby Vault.')
            this.activeModal.close({ installed: true, password: this.vncPassword })
        } catch (err: any) {
            this.notifications.error('Ошибка установки UltraVNC (WinRM)', err?.message || String(err))
        } finally {
            this.busy = false
        }
    }

    async runSSHDeploy (): Promise<void> {
        if (!this.selectedSshProfileId || !this.vncPassword) {
            this.notifications.error('Выберите SSH-профиль и введите VNC-пароль')
            return
        }
        this.busy = true
        this.logOutput = 'Подключение по SSH и установка VNC...\n'
        const src = this.splitInstallerInput()
        try {
            await this.deployService.deployViaSSH({
                sshProfileId: this.selectedSshProfileId,
                targetOs: this.targetOs,
                vncPassword: this.vncPassword,
                port: this.port || 5900,
                localInstallerPath: src.localInstallerPath,
                installerUrl: src.installerUrl,
                onLog: line => {
                    this.logOutput += line
                },
            })
            await this.saveVncPasswordToVault()
            this.fileTransfer.setCachedCredentials(this.host, {
                user: this.winAdminUser,
                password: this.adminPassword,
            })
            this.notifications.info('VNC-сервер установлен', 'Пароль сохранён в Tabby Vault.')
            this.activeModal.close({ installed: true, password: this.vncPassword })
        } catch (err: any) {
            this.notifications.error('Ошибка установки VNC по SSH', err?.message || String(err))
        } finally {
            this.busy = false
        }
    }
}
