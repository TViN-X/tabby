import { Injectable, Injector, NgZone } from '@angular/core'
import { AppService, ConfigService, FileProvider, FileProvidersService, LocaleService, LogService, Logger, PartialProfile } from 'tabby-core'
import { SSHProfile } from 'tabby-ssh'
import { AutoSSHKeyService } from './autoSshKey.service'
import { AutoSSHKeyFileProvider } from '../fileProvider'

const STYLE_ELEMENT_ID = 'tabby-auto-ssh-key-styles'

@Injectable({ providedIn: 'root' })
export class AutoSSHKeyUIIntegrationService {
    private logger: Logger
    private initialized = false
    private started = false
    private observer: MutationObserver | null = null
    private rafScheduled = false
    private lastContextProfileId: string | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private autoSshKey: AutoSSHKeyService,
        private injector: Injector,
        private zone: NgZone,
        logService: LogService,
    ) {
        this.logger = logService.create('auto-ssh-key-ui')
    }

    init (): void {
        if (this.initialized || typeof document === 'undefined') {
            return
        }
        this.initialized = true

        this.app.ready$.subscribe(() => this.start())
        if (document.querySelector('sidebar-plus-tree')) {
            setTimeout(() => this.start(), 0)
        }
    }

    private start (): void {
        if (this.started || typeof document === 'undefined') {
            return
        }
        this.started = true

        this.zone.runOutsideAngular(() => {
            try {
                this.fixTruncatedLocale()
                this.injectStyles()

                document.addEventListener('contextmenu', event => {
                    const target = event.target as HTMLElement | null
                    const row = target?.closest('sidebar-plus-tree .tree-item[data-profile-row][data-profile-id]') as HTMLElement | null
                    this.lastContextProfileId = row ? row.getAttribute('data-profile-id') : null
                }, true)

                this.observer = new MutationObserver(mutations => {
                    for (const m of mutations) {
                        const target = m.target as HTMLElement | null
                        if (!target) continue
                        if (
                            target.closest?.('sidebar-plus-tree') ||
                            target.closest?.('.modal-content') ||
                            target === document.body
                        ) {
                            this.scheduleSync()
                            break
                        }
                    }
                })

                this.observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                })

                this.config.changed$?.subscribe(() => this.scheduleSync())
                this.scheduleSync()
            } catch (err) {
                this.logger.error('Failed to start UI integration', err)
            }
        })
    }

    private fixTruncatedLocale (): void {
        try {
            const localeService = this.injector.get(LocaleService, null as any)
            const translate = (localeService as any)?.translate
            if (!localeService || !translate) {
                return
            }
            const lang = this.config.store?.language || localeService.getLocale()
            if (!lang || lang === 'en-US') {
                return
            }
            const existing = translate.translations?.[lang]
            if (existing && Object.keys(existing).length > 0 && Object.keys(existing).length < 100) {
                const pluginKeys = { ...existing }
                const idx = Array.isArray(translate.langs) ? translate.langs.indexOf(lang) : -1
                if (idx !== -1) {
                    translate.langs.splice(idx, 1)
                }
                this.zone.run(async () => {
                    await localeService.setLocale(lang)
                    translate.setTranslation(lang, pluginKeys, true)
                    this.logger.info(`Restored full Tabby translation for locale ${lang}`)
                })
            }
        } catch (err) {
            this.logger.warn('Could not restore truncated locale:', err)
        }
    }

    private injectStyles (): void {
        if (document.getElementById(STYLE_ELEMENT_ID)) {
            return
        }
        const style = document.createElement('style')
        style.id = STYLE_ELEMENT_ID
        style.textContent = `
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge {
                font-size: 10px;
                line-height: 14px;
                padding: 1px 5px;
                border-radius: 4px;
                font-weight: 600;
                text-transform: lowercase;
                flex: 0 0 auto;
                margin-left: 4px;
                letter-spacing: 0.2px;
                user-select: none;
            }
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge.badge-key {
                background: rgba(46, 204, 113, 0.18);
                color: #2ecc71;
                border: 1px solid rgba(46, 204, 113, 0.35);
            }
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge.badge-pass {
                background: rgba(243, 156, 18, 0.18);
                color: #f39c12;
                border: 1px solid rgba(243, 156, 18, 0.35);
            }
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge.badge-agent {
                background: rgba(52, 152, 219, 0.18);
                color: #3498db;
                border: 1px solid rgba(52, 152, 219, 0.35);
            }
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge.badge-kbi {
                background: rgba(155, 89, 182, 0.18);
                color: #b07cc6;
                border: 1px solid rgba(155, 89, 182, 0.35);
            }
            sidebar-plus-tree .tree-item[data-profile-row] .auto-ssh-key-auth-badge.badge-vnc {
                background: rgba(26, 188, 156, 0.18);
                color: #1abc9c;
                border: 1px solid rgba(26, 188, 156, 0.35);
            }
        `
        document.head.appendChild(style)
    }

    private scheduleSync (): void {
        if (this.rafScheduled) {
            return
        }
        this.rafScheduled = true
        requestAnimationFrame(() => {
            this.rafScheduled = false
            this.syncAll()
        })
    }

    private getSSHProfilesMap (): Map<string, PartialProfile<SSHProfile>> {
        const map = new Map<string, PartialProfile<SSHProfile>>()
        const profiles = this.config.store?.profiles
        if (Array.isArray(profiles)) {
            for (const p of profiles) {
                if (p?.type === 'ssh' && p.id) {
                    map.set(p.id, p)
                }
            }
        }
        return map
    }

    private getAllProfilesMap (): Map<string, PartialProfile<any>> {
        const map = new Map<string, PartialProfile<any>>()
        const profiles = this.config.store?.profiles
        if (Array.isArray(profiles)) {
            for (const p of profiles) {
                if (p?.id) {
                    map.set(p.id, p)
                }
            }
        }
        return map
    }

    private syncAll (): void {
        try {
            const allMap = this.getAllProfilesMap()
            const sshMap = this.getSSHProfilesMap()
            this.syncSidebarBadges(allMap)
            this.syncSidebarContextMenu(sshMap)
            this.syncEditHostModal()
        } catch (err) {
            this.logger.error('Error in syncAll', err)
        }
    }

    private syncSidebarBadges (profilesMap: Map<string, PartialProfile<any>>): void {
        try {
            const rows = document.querySelectorAll('sidebar-plus-tree .tree-item[data-profile-row][data-profile-id]')
            for (const row of Array.from(rows)) {
                const profileId = row.getAttribute('data-profile-id')
                const profile = profileId ? profilesMap.get(profileId) : undefined
                const existing = row.querySelector('.auto-ssh-key-auth-badge') as HTMLElement | null

                const info = this.autoSshKey.getAuthBadgeInfo(profile)
                if (!info) {
                    existing?.remove()
                    continue
                }

                if (
                    existing &&
                    existing.textContent === info.label &&
                    existing.classList.contains(`badge-${info.kind}`)
                ) {
                    continue
                }

                const badge = existing ?? document.createElement('span')
                badge.className = `auto-ssh-key-auth-badge badge-${info.kind}`
                badge.title = info.title
                badge.textContent = info.label

                if (!existing) {
                    const nameEl = row.querySelector('.profile-name')
                    if (nameEl && nameEl.parentElement === row) {
                        nameEl.insertAdjacentElement('afterend', badge)
                    } else {
                        row.appendChild(badge)
                    }
                }
            }
        } catch (err) {
            this.logger.error('Error in syncSidebarBadges', err)
        }
    }

    private syncSidebarContextMenu (sshMap: Map<string, PartialProfile<SSHProfile>>): void {
        try {
            const menu = document.querySelector('sidebar-plus-tree .group-context-menu') as HTMLElement | null
            if (!menu || !this.lastContextProfileId) {
                return
            }
            if (!sshMap.has(this.lastContextProfileId)) {
                return
            }
            if (menu.querySelector('.auto-ssh-key-ctx-item')) {
                return
            }

            const profileId = this.lastContextProfileId
            const item = document.createElement('a')
            item.className = 'group-context-menu-item auto-ssh-key-ctx-item'
            item.href = '#'
            item.innerHTML = '<div class="fa fa-fw fas fa-key me-2"></div>Добавить SSH-ключ'
            item.addEventListener('click', e => {
                e.preventDefault()
                e.stopPropagation()
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
                document.body.click()
                this.zone.run(() => {
                    this.autoSshKey.deployOrConnectForProfile(profileId, 'manual-default')
                })
            })
            menu.appendChild(item)
        } catch (err) {
            this.logger.error('Error in syncSidebarContextMenu', err)
        }
    }

    private syncEditHostModal (): void {
        try {
            const modals = document.querySelectorAll('.modal-content')
            for (const modal of Array.from(modals)) {
                if (modal.querySelector('.auto-ssh-key-edit-btn')) {
                    continue
                }
                const folderIcon = modal.querySelector('button.btn.btn-secondary i.fas.fa-folder-open')
                const nativeAddBtn = folderIcon?.closest('button.btn.btn-secondary') as HTMLButtonElement | null
                if (!nativeAddBtn) {
                    continue
                }
                const container = nativeAddBtn.closest('.mb-3')
                if (!container || !container.querySelector('.list-group')) {
                    continue
                }

                const quickBtn = document.createElement('button')
                quickBtn.type = 'button'
                quickBtn.className = 'btn btn-outline-info ms-2 auto-ssh-key-edit-btn'
                quickBtn.innerHTML = '<i class="fas fa-key me-1"></i>Auto SSH Key (Vault)'
                quickBtn.addEventListener('click', e => {
                    e.preventDefault()
                    e.stopPropagation()
                    this.zone.run(() => {
                        const fileProvidersService = this.injector.get(FileProvidersService)
                        const providers = this.injector.get(FileProvider as any, []) as FileProvider[]
                        const autoProvider = Array.isArray(providers)
                            ? providers.find(p => p instanceof AutoSSHKeyFileProvider)
                            : undefined
                        if (!autoProvider) {
                            nativeAddBtn.click()
                            return
                        }
                        const origSelectProvider = fileProvidersService.selectProvider.bind(fileProvidersService)
                        fileProvidersService.selectProvider = async () => autoProvider
                        try {
                            nativeAddBtn.click()
                        } finally {
                            setTimeout(() => {
                                fileProvidersService.selectProvider = origSelectProvider
                            }, 0)
                        }
                    })
                })

                nativeAddBtn.insertAdjacentElement('afterend', quickBtn)
            }
        } catch (err) {
            this.logger.error('Error in syncEditHostModal', err)
        }
    }
}
