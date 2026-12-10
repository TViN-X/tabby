import * as crypto from 'crypto'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { Injectable, Injector } from '@angular/core'
import {
    AppService,
    BaseTabComponent,
    ConfigService,
    LogService,
    Logger,
    NotificationsService,
    PartialProfile,
    ProfilesService,
    SelectorService,
    SplitTabComponent,
    VAULT_SECRET_TYPE_FILE,
    VaultService,
} from 'tabby-core'
import { SSHProfile, SSHSession, SSHTabComponent } from 'tabby-ssh'
import { AutoSSHKeyConfig, ProfileKeyEntry } from '../config'
import {
    SSHKeyAlgorithm,
    buildAuthorizedKeysCommand,
    generateSSHKeyPair,
    sanitizeKeyComment,
} from '../sshKeygen'

const VAULT_URI_PREFIX = 'vault://'

export interface DeployOptions {
    mode: 'auto' | 'manual-default' | 'manual-dedicated'
}

export interface AuthBadgeInfo {
    label: string
    kind: 'key' | 'agent' | 'pass' | 'kbi' | 'vnc'
    title: string
}

export function classifySSHAuthBadge (profile: PartialProfile<any> | null | undefined): AuthBadgeInfo | null {
    if (!profile) {
        return null
    }
    if (profile.type === 'vnc') {
        return { label: 'vnc', kind: 'vnc', title: 'VNC-подключение' }
    }
    if (profile.type !== 'ssh') {
        return null
    }
    const keys = profile.options?.privateKeys ?? []
    const auth = profile.options?.auth ?? null
    if (keys.length > 0 || auth === 'publicKey') {
        return { label: 'key', kind: 'key', title: 'SSH-ключ' }
    }
    if (auth === 'agent') {
        return { label: 'agent', kind: 'agent', title: 'SSH Agent' }
    }
    if (auth === 'keyboardInteractive') {
        return { label: 'kbi', kind: 'kbi', title: 'Keyboard-interactive' }
    }
    return { label: 'pass', kind: 'pass', title: 'Пароль / без ключа' }
}

@Injectable({ providedIn: 'root' })
export class AutoSSHKeyService {
    private logger: Logger
    private initialized = false
    private observedTabs = new WeakSet<object>()
    private inProgress = new Set<string>()
    private pendingManualDeploy = new Map<string, 'manual-default' | 'manual-dedicated'>()

    constructor (
        private app: AppService,
        private config: ConfigService,
        private vault: VaultService,
        private profilesService: ProfilesService,
        private notifications: NotificationsService,
        private injector: Injector,
        logService: LogService,
    ) {
        this.logger = logService.create('auto-ssh-key')
    }

    init (): void {
        if (this.initialized) {
            return
        }
        this.initialized = true
        this.logger.info('AutoSSHKeyService initialized')

        this.attachExistingTabs()
        this.app.tabOpened$.subscribe(tab => this.observeTab(tab))
        this.app.tabsChanged$.subscribe(() => this.attachExistingTabs())
    }

    get pluginConfig (): AutoSSHKeyConfig {
        if (!this.config.store.autoSshKey) {
            this.config.store.autoSshKey = {
                enabled: true,
                algorithm: 'ed25519',
                keyComment: 'tabby-auto-ssh-key',
                defaultKeyVaultUri: null,
                defaultPublicKey: null,
                defaultKeyFingerprint: null,
                defaultKeyAlgorithm: null,
                profileKeys: {},
                excludedProfileIds: [],
            }
        }
        if (!this.config.store.autoSshKey.profileKeys) {
            this.config.store.autoSshKey.profileKeys = {}
        }
        if (!Array.isArray(this.config.store.autoSshKey.excludedProfileIds)) {
            this.config.store.autoSshKey.excludedProfileIds = []
        }
        return this.config.store.autoSshKey
    }

    private attachExistingTabs (): void {
        if (!Array.isArray(this.app.tabs)) {
            return
        }
        for (const tab of this.app.tabs) {
            this.observeTab(tab)
        }
    }

    private observeTab (tab: BaseTabComponent): void {
        if (!tab) {
            return
        }

        const maybeSplit = tab as unknown as SplitTabComponent
        if (typeof maybeSplit.getAllTabs === 'function') {
            for (const child of maybeSplit.getAllTabs()) {
                this.observeTab(child)
            }
            if (!this.observedTabs.has(tab)) {
                this.observedTabs.add(tab)
                if (maybeSplit.tabAdded$) {
                    maybeSplit.tabAdded$.subscribe(child => this.observeTab(child))
                }
            }
            return
        }

        if (this.observedTabs.has(tab)) {
            return
        }
        this.observedTabs.add(tab)

        const sshTab = tab as SSHTabComponent
        if (sshTab.profile?.type === 'ssh' && sshTab.sessionChanged$) {
            sshTab.sessionChanged$.subscribe(() => {
                this.handleSSHTabConnected(sshTab).catch(err => {
                    this.logger.error('Unexpected error in handleSSHTabConnected', err)
                })
            })
            if (sshTab.sshSession?.open) {
                this.handleSSHTabConnected(sshTab).catch(err => {
                    this.logger.error('Unexpected error in handleSSHTabConnected (initial)', err)
                })
            }
        }
    }

    getAllLeafTabs (): BaseTabComponent[] {
        const result: BaseTabComponent[] = []
        const walk = (t: BaseTabComponent) => {
            if (!t) return
            const maybeSplit = t as unknown as SplitTabComponent
            if (typeof maybeSplit.getAllTabs === 'function') {
                for (const child of maybeSplit.getAllTabs()) {
                    walk(child)
                }
            } else {
                result.push(t)
            }
        }
        if (Array.isArray(this.app.tabs)) {
            for (const tab of this.app.tabs) {
                walk(tab)
            }
        }
        return result
    }

    getAuthBadgeInfo (profile: PartialProfile<SSHProfile> | null | undefined): AuthBadgeInfo | null {
        return classifySSHAuthBadge(profile)
    }

    async deployOrConnectForProfile (
        profileId: string,
        mode: 'manual-default' | 'manual-dedicated' = 'manual-default',
    ): Promise<void> {
        const openTab = this.getAllLeafTabs().find(t => {
            const sshTab = t as SSHTabComponent
            return sshTab.profile?.type === 'ssh' && sshTab.profile?.id === profileId && sshTab.sshSession?.open
        }) as SSHTabComponent | undefined

        if (openTab) {
            await this.deployKeyToTab(openTab, { mode })
            return
        }

        const profiles = await this.profilesService.getProfiles({ includeBuiltin: false })
        const target = profiles.find(p => p.id === profileId && p.type === 'ssh')
        if (!target) {
            this.notifications.error('SSH-профиль не найден')
            return
        }

        this.pendingManualDeploy.set(profileId, mode)
        this.notifications.info(
            `Подключение к ${target.name || target.options?.host}...`,
            'После входа SSH-ключ будет установлен автоматически.',
        )
        await this.profilesService.openNewTabForProfile(target)
    }

    async selectOrCreateKeyViaSelector (profileName?: string): Promise<string | null> {
        if (!this.vault.isEnabled()) {
            this.notifications.error(
                'Tabby Vault отключён',
                'Включите Tabby Vault в настройках, чтобы использовать Auto SSH Key.',
            )
            return null
        }

        const selector = this.injector.get(SelectorService)
        const choice = await selector.show<'default' | 'dedicated' | null>('Auto SSH Key (Vault)', [
            {
                name: 'Использовать общий SSH-ключ (Tabby Vault)',
                description: 'Создаётся один раз и переиспользуется на серверах',
                icon: 'fas fa-key',
                result: 'default',
            },
            {
                name: 'Создать новый отдельный SSH-ключ (Tabby Vault)',
                description: 'Уникальный ключ для этого хоста',
                icon: 'fas fa-plus-circle',
                result: 'dedicated',
            },
        ]).catch(() => null)

        if (!choice) {
            return null
        }

        if (choice === 'default') {
            const def = await this.ensureDefaultKey(false)
            return def?.vaultUri ?? null
        }

        const cfg = this.pluginConfig
        const algorithm: SSHKeyAlgorithm = cfg.algorithm || 'ed25519'
        const comment = sanitizeKeyComment(`${cfg.keyComment || 'tabby-auto-ssh-key'}-${profileName || 'custom'}`)
        const generated = generateSSHKeyPair(algorithm, comment)
        return this.storePrivateKeyInVault(
            generated.privateKeyPem,
            `Auto SSH Key (${profileName || 'custom'}, ${algorithm})`,
        )
    }

    private getProfileKey (profile: SSHProfile): string {
        return profile.id || `${profile.options.user}@${profile.options.host}:${profile.options.port ?? 22}`
    }

    isProfileExcluded (profileId?: string): boolean {
        if (!profileId) {
            return false
        }
        return this.pluginConfig.excludedProfileIds.includes(profileId)
    }

    async setProfileExcluded (profileId: string, excluded: boolean): Promise<void> {
        const list = this.pluginConfig.excludedProfileIds
        const idx = list.indexOf(profileId)
        if (excluded && idx === -1) {
            list.push(profileId)
        } else if (!excluded && idx !== -1) {
            list.splice(idx, 1)
        }
        await this.config.save()
    }

    private getStoredProfile (profileId?: string): PartialProfile<SSHProfile> | null {
        if (!profileId || !Array.isArray(this.config.store.profiles)) {
            return null
        }
        return this.config.store.profiles.find((p: PartialProfile<SSHProfile>) => p.id === profileId) ?? null
    }

    private hasConfiguredPrivateKeys (tab: SSHTabComponent): boolean {
        const runtimeKeys = tab.profile?.options?.privateKeys ?? []
        if (runtimeKeys.length > 0) {
            return true
        }
        const stored = this.getStoredProfile(tab.profile?.id)
        const storedKeys = stored?.options?.privateKeys ?? []
        return storedKeys.length > 0
    }

    async handleSSHTabConnected (tab: SSHTabComponent): Promise<void> {
        if (!tab.sshSession?.open || !tab.sshSession?.ssh) {
            return
        }

        const profileId = tab.profile?.id
        const pendingMode = profileId ? this.pendingManualDeploy.get(profileId) : undefined
        if (pendingMode && profileId) {
            this.pendingManualDeploy.delete(profileId)
            this.logger.info(`Running pending manual SSH key deploy (${pendingMode}) for ${tab.profile?.name || tab.profile?.options?.host}`)
            await this.deployKeyToTab(tab, { mode: pendingMode })
            return
        }

        if (!this.pluginConfig.enabled) {
            this.logger.debug('Auto-deploy skipped: disabled in settings')
            return
        }
        if (this.isProfileExcluded(profileId)) {
            this.logger.debug(`Auto-deploy skipped: profile ${profileId} is excluded`)
            return
        }
        if (this.hasConfiguredPrivateKeys(tab)) {
            this.logger.debug(`Auto-deploy skipped: profile ${tab.profile?.name} already has privateKeys`)
            return
        }

        this.logger.info(`Auto-deploying SSH key for ${tab.profile?.name || tab.profile?.options?.host}`)
        await this.deployKeyToTab(tab, { mode: 'auto' })
    }

    async deployKeyToTab (tab: SSHTabComponent, options: DeployOptions): Promise<void> {
        if (!tab.sshSession?.open || !tab.sshSession?.ssh) {
            if (options.mode !== 'auto') {
                this.notifications.error('SSH-сессия не активна')
            }
            return
        }

        const profile = tab.profile
        const lockKey = this.getProfileKey(profile)
        if (this.inProgress.has(lockKey)) {
            return
        }
        this.inProgress.add(lockKey)

        try {
            let keyEntry: { vaultUri: string; publicKey: string } | null = null

            if (options.mode === 'manual-dedicated') {
                const created = await this.createDedicatedKeyForProfile(profile, true)
                if (!created) {
                    return
                }
                keyEntry = { vaultUri: created.vaultUri, publicKey: created.publicKey }
            } else {
                const profileId = profile.id
                const dedicated = profileId ? this.pluginConfig.profileKeys[profileId] : undefined
                if (dedicated?.vaultUri && dedicated?.publicKey) {
                    const exists = await this.verifyVaultSecretExists(dedicated.vaultUri)
                    if (!exists) {
                        return
                    }
                    keyEntry = { vaultUri: dedicated.vaultUri, publicKey: dedicated.publicKey }
                } else {
                    const def = await this.ensureDefaultKey(false)
                    if (!def) {
                        return
                    }
                    keyEntry = { vaultUri: def.vaultUri, publicKey: def.publicKey }
                }
            }

            const cmd = buildAuthorizedKeysCommand(keyEntry.publicKey)
            const { stdout, stderr } = await this.execRemoteCommand(tab.sshSession, cmd)

            if (stdout.includes('TABBY_KEY_STATUS:ADDED')) {
                await this.attachKeyToProfile(tab, keyEntry.vaultUri, options.mode === 'manual-dedicated')
                this.notifications.info(
                    `SSH-ключ установлен на ${profile.name || profile.options.host}`,
                    'Ключ сохранён в Tabby Vault и добавлен в профиль (режим Авто).',
                )
            } else if (stdout.includes('TABBY_KEY_STATUS:ALREADY_EXISTS')) {
                await this.attachKeyToProfile(tab, keyEntry.vaultUri, options.mode === 'manual-dedicated')
                this.notifications.info(
                    `SSH-ключ уже присутствует на ${profile.name || profile.options.host}`,
                    'Профиль обновлён для входа по ключу.',
                )
            } else {
                const details = (stderr || stdout || 'Неизвестный ответ сервера').trim()
                this.logger.warn('Unexpected authorized_keys command output:', details)
                if (options.mode === 'auto' && profile.id) {
                    await this.setProfileExcluded(profile.id, true)
                    this.notifications.info(
                        `Авто-установка SSH-ключа отключена для ${profile.name || profile.options.host}`,
                        'Устройство не поддерживает установку ключа. При необходимости установите вручную.',
                    )
                } else {
                    this.notifications.error(
                        `Не удалось установить SSH-ключ на ${profile.name || profile.options.host}`,
                        details.slice(0, 200),
                    )
                }
            }
        } catch (err: any) {
            const msg = err?.message || String(err)
            this.logger.error('Failed to deploy SSH key:', err)
            if (options.mode === 'auto' && profile.id) {
                await this.setProfileExcluded(profile.id, true)
                this.notifications.info(
                    `Авто-установка SSH-ключа отключена для ${profile.name || profile.options.host}`,
                    'Устройство не поддерживает установку ключа. При необходимости установите вручную.',
                )
            } else {
                this.notifications.error(
                    `Ошибка установки SSH-ключа на ${profile.name || profile.options.host}`,
                    msg,
                )
            }
        } finally {
            this.inProgress.delete(lockKey)
        }
    }

    async ensureDefaultKey (forceRegenerate = false): Promise<{
        vaultUri: string
        publicKey: string
        fingerprint: string
        algorithm: SSHKeyAlgorithm
    } | null> {
        if (!this.vault.isEnabled()) {
            this.notifications.error(
                'Tabby Vault отключён',
                'Включите Tabby Vault в настройках, чтобы безопасно хранить и синхронизировать SSH-ключи.',
            )
            return null
        }

        const cfg = this.pluginConfig
        if (!forceRegenerate && cfg.defaultKeyVaultUri && cfg.defaultPublicKey) {
            const exists = await this.verifyVaultSecretExists(cfg.defaultKeyVaultUri)
            if (!exists) {
                return null
            }
            return {
                vaultUri: cfg.defaultKeyVaultUri,
                publicKey: cfg.defaultPublicKey,
                fingerprint: cfg.defaultKeyFingerprint || '',
                algorithm: cfg.defaultKeyAlgorithm || cfg.algorithm || 'ed25519',
            }
        }

        const algorithm: SSHKeyAlgorithm = cfg.algorithm || 'ed25519'
        const comment = sanitizeKeyComment(cfg.keyComment || 'tabby-auto-ssh-key')
        const generated = generateSSHKeyPair(algorithm, comment)
        const vaultUri = await this.storePrivateKeyInVault(
            generated.privateKeyPem,
            `Auto SSH Key (Default, ${algorithm})`,
        )
        if (!vaultUri) {
            return null
        }

        cfg.defaultKeyVaultUri = vaultUri
        cfg.defaultPublicKey = generated.publicKey
        cfg.defaultKeyFingerprint = generated.fingerprint
        cfg.defaultKeyAlgorithm = generated.algorithm
        await this.config.save()

        return {
            vaultUri,
            publicKey: generated.publicKey,
            fingerprint: generated.fingerprint,
            algorithm: generated.algorithm,
        }
    }

    async exportKeysToSystem (): Promise<{ exported: number; dir: string } | null> {
        if (!this.vault.isEnabled()) {
            this.notifications.error(
                'Tabby Vault отключён',
                'Включите Tabby Vault в настройках, чтобы экспортировать ключи.',
            )
            return null
        }

        const sshDir = path.join(os.homedir(), '.ssh')
        fs.mkdirSync(sshDir, { recursive: true, mode: 0o700 })

        let exported = 0
        const cfg = this.pluginConfig

        const writeKeyPair = async (baseName: string, vaultUri: string, publicKey: string | null) => {
            if (!vaultUri.startsWith(VAULT_URI_PREFIX)) {
                return
            }
            const id = vaultUri.substring(VAULT_URI_PREFIX.length)
            const secret = await this.vault.getSecret(VAULT_SECRET_TYPE_FILE, { id })
            if (!secret?.value) {
                return
            }
            const privPem = Buffer.from(secret.value, 'base64').toString('utf8')
            const privPath = path.join(sshDir, baseName)
            fs.writeFileSync(privPath, privPem, { mode: 0o600 })
            if (publicKey) {
                fs.writeFileSync(`${privPath}.pub`, publicKey.trim() + '\n', { mode: 0o644 })
            }
            exported++
        }

        try {
            let defaultKeyFileName: string | null = null
            if (cfg.defaultKeyVaultUri) {
                const alg = cfg.defaultKeyAlgorithm || cfg.algorithm || 'ed25519'
                defaultKeyFileName = `tabby_auto_${alg}`
                await writeKeyPair(defaultKeyFileName, cfg.defaultKeyVaultUri, cfg.defaultPublicKey)
            }

            for (const [profileId, entry] of Object.entries(cfg.profileKeys || {})) {
                if (!entry?.vaultUri) {
                    continue
                }
                const stored = this.getStoredProfile(profileId)
                const rawName = stored?.name || stored?.options?.host || profileId
                const safeName = rawName.replace(/[^A-Za-z0-9._-]/g, '_')
                await writeKeyPair(`tabby_auto_${safeName}`, entry.vaultUri, entry.publicKey)
            }

            if (defaultKeyFileName) {
                this.updateSshConfig(sshDir, defaultKeyFileName)
            }
        } catch (err: any) {
            if (String(err?.message || err).includes('Vault unlock cancelled')) {
                this.notifications.info('Разблокировка Tabby Vault отменена', 'Экспорт ключей отменён.')
                return null
            }
            throw err
        }

        return { exported, dir: sshDir }
    }

    private updateSshConfig (sshDir: string, defaultKeyFileName: string): void {
        const configPath = path.join(sshDir, 'config')
        const beginMarker = '# BEGIN TABBY-AUTO-SSH-KEY'
        const endMarker = '# END TABBY-AUTO-SSH-KEY'
        const block = [
            beginMarker,
            'Host *',
            `    IdentityFile ~/.ssh/${defaultKeyFileName}`,
            endMarker,
        ].join('\n')

        let existing = ''
        if (fs.existsSync(configPath)) {
            existing = fs.readFileSync(configPath, 'utf8')
        }

        const escapedBegin = beginMarker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const escapedEnd = endMarker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const blockRegex = new RegExp(`${escapedBegin}[\\s\\S]*?${escapedEnd}\\r?\\n?`, 'g')

        const cleaned = existing.replace(blockRegex, '').trimEnd()
        const updated = cleaned ? `${cleaned}\n\n${block}\n` : `${block}\n`
        fs.writeFileSync(configPath, updated, { mode: 0o600 })
    }

    async createDedicatedKeyForProfile (
        profile: PartialProfile<SSHProfile>,
        attachToStoredProfile = true,
    ): Promise<ProfileKeyEntry | null> {
        if (!this.vault.isEnabled()) {
            this.notifications.error(
                'Tabby Vault отключён',
                'Включите Tabby Vault в настройках, чтобы создавать и хранить SSH-ключи.',
            )
            return null
        }

        const profileId = profile.id
        if (!profileId) {
            this.notifications.error('Невозможно создать отдельный ключ для временного профиля без ID')
            return null
        }

        const cfg = this.pluginConfig
        const algorithm: SSHKeyAlgorithm = cfg.algorithm || 'ed25519'
        const hostLabel = profile.options?.host || profile.name || profileId
        const comment = sanitizeKeyComment(`${cfg.keyComment || 'tabby-auto-ssh-key'}-${hostLabel}`)
        const generated = generateSSHKeyPair(algorithm, comment)

        const vaultUri = await this.storePrivateKeyInVault(
            generated.privateKeyPem,
            `Auto SSH Key (${profile.name || hostLabel}, ${algorithm})`,
        )
        if (!vaultUri) {
            return null
        }

        const entry: ProfileKeyEntry = {
            vaultUri,
            publicKey: generated.publicKey,
            fingerprint: generated.fingerprint,
            algorithm: generated.algorithm,
            createdAt: new Date().toISOString(),
        }

        cfg.profileKeys[profileId] = entry
        if (attachToStoredProfile) {
            const stored = this.getStoredProfile(profileId)
            if (stored) {
                stored.options = stored.options || {}
                const existing = Array.isArray(stored.options.privateKeys) ? stored.options.privateKeys : []
                stored.options.privateKeys = [vaultUri, ...existing.filter(k => k !== vaultUri)]
                stored.options.auth = null
            }
        }
        await this.config.save()
        return entry
    }

    private async verifyVaultSecretExists (vaultUri: string): Promise<boolean> {
        if (!vaultUri.startsWith(VAULT_URI_PREFIX)) {
            return false
        }
        const id = vaultUri.substring(VAULT_URI_PREFIX.length)
        try {
            const secret = await this.vault.getSecret(VAULT_SECRET_TYPE_FILE, { id })
            return !!secret
        } catch (err: any) {
            if (String(err?.message || err).includes('Vault unlock cancelled')) {
                this.notifications.info('Разблокировка Tabby Vault отменена', 'Автоматическая установка SSH-ключа пропущена.')
                return false
            }
            throw err
        }
    }

    private async storePrivateKeyInVault (privateKeyPem: string, description: string): Promise<string | null> {
        const id = crypto.randomBytes(32).toString('hex')
        try {
            await this.vault.addSecret({
                type: VAULT_SECRET_TYPE_FILE,
                key: {
                    id,
                    description,
                },
                value: Buffer.from(privateKeyPem, 'utf8').toString('base64'),
            })
            return `${VAULT_URI_PREFIX}${id}`
        } catch (err: any) {
            if (String(err?.message || err).includes('Vault unlock cancelled')) {
                this.notifications.info('Разблокировка Tabby Vault отменена', 'Сохранение SSH-ключа пропущено.')
                return null
            }
            throw err
        }
    }

    private async attachKeyToProfile (tab: SSHTabComponent, vaultUri: string, prepend: boolean): Promise<void> {
        const stored = this.getStoredProfile(tab.profile?.id)
        if (stored) {
            stored.options = stored.options || {}
            const current = Array.isArray(stored.options.privateKeys) ? stored.options.privateKeys : []
            if (prepend) {
                stored.options.privateKeys = [vaultUri, ...current.filter(k => k !== vaultUri)]
            } else if (!current.includes(vaultUri)) {
                stored.options.privateKeys = [...current, vaultUri]
            }
            stored.options.auth = null
            await this.config.save()
        }

        if (tab.profile?.options) {
            const runtimeKeys = Array.isArray(tab.profile.options.privateKeys) ? tab.profile.options.privateKeys : []
            if (prepend) {
                tab.profile.options.privateKeys = [vaultUri, ...runtimeKeys.filter(k => k !== vaultUri)]
            } else if (!runtimeKeys.includes(vaultUri)) {
                tab.profile.options.privateKeys = [...runtimeKeys, vaultUri]
            }
            tab.profile.options.auth = null
        }
    }

    private async execRemoteCommand (
        sshSession: SSHSession,
        command: string,
        timeoutMs = 15000,
    ): Promise<{ stdout: string; stderr: string }> {
        const client = sshSession.ssh
        if (!client || typeof client.openSessionChannel !== 'function') {
            throw new Error('SSH client does not support opening session channels')
        }

        const channel = await client.activateChannel(await client.openSessionChannel())
        const decoder = new TextDecoder('utf-8')

        return new Promise((resolve, reject) => {
            let stdout = ''
            let stderr = ''
            let settled = false
            const subs: Array<{ unsubscribe: () => void }> = []

            const cleanup = () => {
                clearTimeout(timer)
                for (const sub of subs) {
                    try {
                        sub.unsubscribe()
                    } catch {
                        // ignore
                    }
                }
                try {
                    channel.close()
                } catch {
                    // ignore
                }
            }

            const finish = () => {
                if (settled) {
                    return
                }
                settled = true
                cleanup()
                resolve({ stdout, stderr })
            }

            const fail = (err: any) => {
                if (settled) {
                    return
                }
                settled = true
                cleanup()
                reject(err)
            }

            const timer = setTimeout(() => {
                fail(new Error('SSH command timed out'))
            }, timeoutMs)

            const decodeChunk = (chunk: any): string => {
                if (typeof chunk === 'string') {
                    return chunk
                }
                if (Buffer.isBuffer(chunk)) {
                    return chunk.toString('utf8')
                }
                if (chunk instanceof ArrayBuffer || ArrayBuffer.isView(chunk)) {
                    return decoder.decode(chunk as ArrayBufferView, { stream: true })
                }
                return String(chunk ?? '')
            }

            if (channel.data$) {
                subs.push(channel.data$.subscribe({
                    next: (chunk: any) => {
                        stdout += decodeChunk(chunk)
                        if (stdout.includes('TABBY_AUTO_SSH_KEY_DONE')) {
                            finish()
                        }
                    },
                    error: (err: any) => fail(err),
                    complete: () => setTimeout(finish, 100),
                }))
            }

            if (channel.extendedData$) {
                subs.push(channel.extendedData$.subscribe({
                    next: (chunk: any) => {
                        stderr += decodeChunk(chunk)
                    },
                }))
            }

            if (channel.closed$) {
                subs.push(channel.closed$.subscribe(() => {
                    setTimeout(finish, 100)
                }))
            }

            const execPromise = typeof channel.requestExec === 'function'
                ? channel.requestExec(command)
                : typeof channel.exec === 'function'
                    ? channel.exec(command)
                    : null

            if (!execPromise) {
                fail(new Error('SSH channel does not expose requestExec or exec'))
                return
            }

            execPromise.catch((err: any) => fail(err))
        })
    }
}
