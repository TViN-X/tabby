import { Component, OnInit } from '@angular/core'
import { ConfigService, NotificationsService, PartialProfile, ProfilesService, VaultService } from 'tabby-core'
import { SSHProfile } from 'tabby-ssh'
import { AutoSSHKeyConfig } from '../config'
import { AutoSSHKeyService } from '../services/autoSshKey.service'

@Component({
    selector: 'auto-ssh-key-settings-tab',
    template: require('./autoSshKeySettingsTab.component.html'),
    styles: [require('./autoSshKeySettingsTab.component.css')],
})
export class AutoSSHKeySettingsTabComponent implements OnInit {
    sshProfiles: PartialProfile<SSHProfile>[] = []
    busy = false

    constructor (
        public config: ConfigService,
        public vault: VaultService,
        public autoSshKey: AutoSSHKeyService,
        private profilesService: ProfilesService,
        private notifications: NotificationsService,
    ) { }

    get cfg (): AutoSSHKeyConfig {
        return this.autoSshKey.pluginConfig
    }

    async ngOnInit (): Promise<void> {
        await this.refreshProfiles()
    }

    async refreshProfiles (): Promise<void> {
        const all = await this.profilesService.getProfiles({ includeBuiltin: false })
        this.sshProfiles = all.filter(p => p.type === 'ssh')
    }

    async saveConfig (): Promise<void> {
        await this.config.save()
    }

    async generateDefaultKey (forceRegenerate: boolean): Promise<void> {
        this.busy = true
        try {
            const res = await this.autoSshKey.ensureDefaultKey(forceRegenerate)
            if (res) {
                this.notifications.info(
                    forceRegenerate ? 'Общий SSH-ключ перегенерирован' : 'Общий SSH-ключ создан',
                    `Отпечаток: ${res.fingerprint}`,
                )
            }
        } finally {
            this.busy = false
        }
    }

    copyPublicKey (text: string | null): void {
        if (!text) {
            return
        }
        navigator.clipboard?.writeText(text)
        this.notifications.info('Публичный ключ скопирован в буфер обмена')
    }

    getProfileKeyStatus (profile: PartialProfile<SSHProfile>): string {
        if (profile.id && this.cfg.profileKeys[profile.id]) {
            return 'Отдельный ключ (Vault)'
        }
        const keys = profile.options?.privateKeys ?? []
        if (this.cfg.defaultKeyVaultUri && keys.includes(this.cfg.defaultKeyVaultUri)) {
            return 'Общий ключ (Vault)'
        }
        if (keys.length > 0) {
            return `Пользовательский ключ (${keys.length})`
        }
        return 'Нет ключа'
    }

    async createDedicatedKey (profile: PartialProfile<SSHProfile>): Promise<void> {
        this.busy = true
        try {
            const entry = await this.autoSshKey.createDedicatedKeyForProfile(profile, true)
            if (entry) {
                this.notifications.info(
                    `Отдельный ключ создан для ${profile.name || profile.options?.host}`,
                    `Отпечаток: ${entry.fingerprint}`,
                )
                await this.refreshProfiles()
            }
        } finally {
            this.busy = false
        }
    }

    isExcluded (profile: PartialProfile<SSHProfile>): boolean {
        return this.autoSshKey.isProfileExcluded(profile.id)
    }

    async toggleExcluded (profile: PartialProfile<SSHProfile>): Promise<void> {
        if (!profile.id) {
            return
        }
        await this.autoSshKey.setProfileExcluded(profile.id, !this.isExcluded(profile))
    }

    async exportKeysToSystem (): Promise<void> {
        this.busy = true
        try {
            const res = await this.autoSshKey.exportKeysToSystem()
            if (res) {
                this.notifications.info(
                    `Экспортировано ключей: ${res.exported}`,
                    `Папка: ${res.dir}`,
                )
            }
        } catch (err: any) {
            this.notifications.error('Ошибка экспорта ключей', err?.message || String(err))
        } finally {
            this.busy = false
        }
    }
}
