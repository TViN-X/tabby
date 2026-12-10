import { Component, ElementRef, Injector, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import type RFB from '@novnc/novnc'
import { BaseTabComponent, NotificationsService, PromptModalComponent } from 'tabby-core'
import { VNCProfile } from '../api'
import { VNCBridgeHandle, VNCBridgeService } from '../services/vncBridge.service'
import { VNCFileTransferService } from '../services/vncFileTransfer.service'
import { VNCPasswordService } from '../services/vncPassword.service'
import { TightVNCClipboardChannel } from '../tightvncClipboard'
import { VNCDeployModalComponent } from './vncDeployModal.component'
import { VNCFilesModalComponent } from './vncFilesModal.component'

@Component({
    selector: 'vnc-tab',
    template: require('./vncTab.component.html'),
    styles: [require('./vncTab.component.css')],
})
export class VNCTabComponent extends BaseTabComponent implements OnInit, OnDestroy {
    profile!: VNCProfile
    @ViewChild('tabRoot', { static: true }) tabRootEl!: ElementRef<HTMLElement>
    @ViewChild('screen', { static: true }) screenEl!: ElementRef<HTMLElement>

    session: { open: boolean } | null = null
    status: 'connecting' | 'connected' | 'disconnected' | 'error' = 'connecting'
    errorMessage = ''
    scaleViewport = true
    viewOnly = false
    isFullscreen = false
    toolbarPinned = false
    dragOverViewport = false
    resolution = 'auto'
    readonly resolutionOptions = [
        { value: 'auto', label: 'Авто' },
        { value: 'fit', label: 'По окну (растянуть)' },
        { value: '1920x1080', label: '1920×1080' },
        { value: '1600x900', label: '1600×900' },
        { value: '1366x768', label: '1366×768' },
        { value: '1280x720', label: '1280×720' },
        { value: '1024x768', label: '1024×768' },
    ]

    private rfb: RFB | null = null
    private bridge: VNCBridgeHandle | null = null
    private activePassword = ''
    private clipboardChannel: TightVNCClipboardChannel | null = null
    private clipboardTimer: any = null
    private lastSyncedClipboard = ''
    private readonly onFullscreenChange = () => {
        this.zone.run(() => {
            this.isFullscreen = document.fullscreenElement === this.tabRootEl?.nativeElement
            if (!this.isFullscreen) {
                this.toolbarPinned = false
            }
        })
    }

    constructor (
        injector: Injector,
        private bridgeService: VNCBridgeService,
        private fileTransfer: VNCFileTransferService,
        private passwordService: VNCPasswordService,
        private notifications: NotificationsService,
        private ngbModal: NgbModal,
        private zone: NgZone,
    ) {
        super(injector)
    }

    async ngOnInit (): Promise<void> {
        this.scaleViewport = this.profile?.options?.scaleViewport ?? true
        this.viewOnly = this.profile?.options?.viewOnly ?? false
        this.resolution = this.profile?.options?.resolution || 'auto'
        document.addEventListener('fullscreenchange', this.onFullscreenChange)
        this.setTitle(this.profile?.name || `${this.profile?.options?.host}:${this.profile?.options?.port || 5900}`)
        await this.connect()
    }

    ngOnDestroy (): void {
        document.removeEventListener('fullscreenchange', this.onFullscreenChange)
        this.disconnect()
        super.ngOnDestroy()
    }

    disconnect (): void {
        this.stopClipboardSync()
        this.session = null
        try {
            this.rfb?.disconnect()
        } catch {
            // ignore
        }
        this.rfb = null
        try {
            this.bridge?.close()
        } catch {
            // ignore
        }
        this.bridge = null
    }

    async connect (): Promise<void> {
        this.disconnect()
        this.status = 'connecting'
        this.errorMessage = ''

        const host = this.profile?.options?.host
        const port = this.profile?.options?.port || 5900
        if (!host) {
            this.status = 'error'
            this.errorMessage = 'Не указан хост для VNC-подключения'
            return
        }

        try {
            let password = await this.passwordService.loadPassword(host, port)
            if (password == null) {
                password = await this.promptForPassword(host, port)
            }
            this.activePassword = password || ''

            this.bridge = await this.bridgeService.createBridge(
                host,
                port,
                this.profile.options.sshTunnelProfileId,
            )

            const container = this.screenEl.nativeElement
            container.innerHTML = ''

            const novncModule = await import(/* webpackMode: "eager" */ '@novnc/novnc')
            const RFBClass = novncModule.default

            this.zone.runOutsideAngular(() => {
                const rfb = new RFBClass(container, this.bridge!.wsUrl, {
                    credentials: password ? { password } : undefined,
                })
                rfb.scaleViewport = this.scaleViewport
                rfb.viewOnly = this.viewOnly
                rfb.resizeSession = this.profile?.options?.resizeSession ?? false
                rfb.qualityLevel = this.profile?.options?.qualityLevel ?? 6
                rfb.compressionLevel = this.profile?.options?.compressionLevel ?? 2

                rfb.addEventListener('connect', () => {
                    this.zone.run(() => {
                        this.session = { open: true }
                        this.status = 'connected'
                        this.errorMessage = ''
                        this.applyResolution(this.resolution)
                        this.startClipboardSync(host, port, this.activePassword)
                    })
                })

                rfb.addEventListener('disconnect', (e: any) => {
                    this.zone.run(() => {
                        this.session = null
                        const clean = !!e?.detail?.clean
                        if (this.status !== 'error') {
                            this.status = clean ? 'disconnected' : 'error'
                            if (!clean && !this.errorMessage) {
                                this.errorMessage = 'Соединение с VNC-сервером прервано или сервер недоступен'
                            }
                        }
                    })
                })

                rfb.addEventListener('credentialsrequired', async () => {
                    const pw = await this.zone.run(() => this.promptForPassword(host, port))
                    if (pw != null) {
                        this.activePassword = pw
                        rfb.sendCredentials({ password: pw })
                    } else {
                        rfb.disconnect()
                    }
                })

                rfb.addEventListener('clipboard', (e: any) => {
                    if (this.clipboardChannel?.isUtf8Supported) {
                        return
                    }
                    const text = e?.detail?.text
                    if (typeof text === 'string' && text.length > 0 && text !== this.lastSyncedClipboard) {
                        this.lastSyncedClipboard = text
                        this.writeLocalClipboard(text)
                    }
                })

                this.rfb = rfb
            })
        } catch (err: any) {
            this.status = 'error'
            this.errorMessage = err?.message || String(err)
        }
    }

    private async promptForPassword (host: string, port: number): Promise<string | null> {
        const modal = this.ngbModal.open(PromptModalComponent)
        modal.componentInstance.prompt = `VNC-пароль для ${host}:${port}`
        modal.componentInstance.password = true
        modal.componentInstance.showRememberCheckbox = true
        const res = await modal.result.catch(() => null)
        if (typeof res?.value !== 'string') {
            return null
        }
        if (res.remember && res.value.length > 0) {
            await this.passwordService.savePassword(host, port, res.value)
        }
        return res.value
    }

    toggleScale (): void {
        this.scaleViewport = !this.scaleViewport
        if (this.rfb) {
            this.rfb.scaleViewport = this.scaleViewport
        }
    }

    toggleViewOnly (): void {
        this.viewOnly = !this.viewOnly
        if (this.rfb) {
            this.rfb.viewOnly = this.viewOnly
        }
    }

    sendCtrlAltDel (): void {
        this.rfb?.sendCtrlAltDel()
    }

    private readLocalClipboard (): string {
        try {
            const electron = (globalThis as any).require?.('electron')
            if (electron?.clipboard) {
                return electron.clipboard.readText() || ''
            }
        } catch {
            // ignore
        }
        return ''
    }

    private writeLocalClipboard (text: string): void {
        try {
            const electron = (globalThis as any).require?.('electron')
            if (electron?.clipboard) {
                electron.clipboard.writeText(text)
                return
            }
        } catch {
            // ignore
        }
        navigator.clipboard?.writeText(text).catch(() => null)
    }

    private stopClipboardSync (): void {
        if (this.clipboardTimer) {
            clearInterval(this.clipboardTimer)
            this.clipboardTimer = null
        }
        this.clipboardChannel?.close()
        this.clipboardChannel = null
    }

    private async startClipboardSync (host: string, port: number, password: string): Promise<void> {
        this.stopClipboardSync()
        this.lastSyncedClipboard = this.readLocalClipboard()

        const channel = await this.fileTransfer.openTightVNCClipboardChannel(
            host,
            port,
            password,
            this.profile?.options?.sshTunnelProfileId || null,
        )
        if (this.status !== 'connected') {
            channel?.close()
            return
        }

        if (channel) {
            this.clipboardChannel = channel
            channel.onRemoteClipboard = text => {
                if (typeof text === 'string' && text.length > 0 && text !== this.lastSyncedClipboard) {
                    this.lastSyncedClipboard = text
                    this.writeLocalClipboard(text)
                }
            }
            if (this.lastSyncedClipboard) {
                channel.sendClipboard(this.lastSyncedClipboard)
            }
        }

        this.zone.runOutsideAngular(() => {
            this.clipboardTimer = setInterval(() => {
                if (this.status !== 'connected') return
                const current = this.readLocalClipboard()
                if (current && current !== this.lastSyncedClipboard) {
                    this.lastSyncedClipboard = current
                    if (this.clipboardChannel?.isUtf8Supported) {
                        this.clipboardChannel.sendClipboard(current)
                    } else {
                        this.rfb?.clipboardPasteFrom(current)
                    }
                }
            }, 700)
        })
    }

    async sendClipboard (): Promise<void> {
        try {
            let text = this.readLocalClipboard()
            if (!text && navigator.clipboard?.readText) {
                text = await navigator.clipboard.readText()
            }
            if (text) {
                this.lastSyncedClipboard = text
                if (this.clipboardChannel?.isUtf8Supported) {
                    this.clipboardChannel.sendClipboard(text)
                } else {
                    this.rfb?.clipboardPasteFrom(text)
                }
                this.notifications.info('Буфер обмена отправлен на удалённый экран')
            }
        } catch {
            this.notifications.error('Не удалось прочитать буфер обмена')
        }
    }

    toggleFullscreen (): void {
        const el = this.tabRootEl?.nativeElement
        if (!el) return
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => null)
        } else {
            el.requestFullscreen?.().catch(() => null)
        }
    }

    toggleToolbarPin (): void {
        this.toolbarPinned = !this.toolbarPinned
    }

    applyResolution (res?: string): void {
        const value = res || this.resolution || 'auto'
        this.resolution = value
        if (this.profile?.options) {
            this.profile.options.resolution = value
        }
        const screen = this.screenEl?.nativeElement
        if (screen) {
            if (value === 'auto' || value === 'fit') {
                screen.style.width = ''
                screen.style.height = ''
                screen.style.maxWidth = ''
                screen.style.maxHeight = ''
            } else if (/^\d+x\d+$/.test(value)) {
                const [w, h] = value.split('x')
                screen.style.width = `${w}px`
                screen.style.height = `${h}px`
                screen.style.maxWidth = '100%'
                screen.style.maxHeight = '100%'
            }
        }
        if (this.rfb) {
            if (value === 'auto') {
                this.rfb.resizeSession = false
                this.rfb.scaleViewport = this.scaleViewport
            } else {
                this.rfb.resizeSession = true
                this.rfb.scaleViewport = true
                this.scaleViewport = true
            }
        }
        if (value !== 'auto') {
            window.dispatchEvent(new Event('resize'))
        }
    }

    openFilesModal (pendingFiles?: File[]): void {
        const modal = this.ngbModal.open(VNCFilesModalComponent, { size: 'lg' })
        modal.componentInstance.host = this.profile?.options?.host || ''
        modal.componentInstance.port = this.profile?.options?.port || 5900
        modal.componentInstance.vncPassword = this.activePassword
        modal.componentInstance.winAdminUser = this.profile?.options?.winAdminUser || ''
        modal.componentInstance.sshTunnelProfileId = this.profile?.options?.sshTunnelProfileId || null
        if (pendingFiles && pendingFiles.length > 0) {
            modal.componentInstance.pendingFiles = pendingFiles
        }
    }

    onViewportDragOver (event: DragEvent): void {
        if (!event.dataTransfer?.types?.includes('Files')) return
        event.preventDefault()
        event.stopPropagation()
        this.dragOverViewport = true
    }

    onViewportDragLeave (event: DragEvent): void {
        event.preventDefault()
        event.stopPropagation()
        this.dragOverViewport = false
    }

    onViewportDrop (event: DragEvent): void {
        if (!event.dataTransfer?.files?.length) return
        event.preventDefault()
        event.stopPropagation()
        this.dragOverViewport = false
        const files = Array.from(event.dataTransfer.files)
        this.openFilesModal(files)
    }

    openDeployModal (): void {
        const modal = this.ngbModal.open(VNCDeployModalComponent, { size: 'lg' })
        modal.componentInstance.host = this.profile?.options?.host || ''
        modal.componentInstance.port = this.profile?.options?.port || 5900
        modal.componentInstance.winAdminUser = this.profile?.options?.winAdminUser || ''
        modal.componentInstance.sshTunnelProfileId = this.profile?.options?.sshTunnelProfileId || null
        modal.result.then(res => {
            if (res?.installed) {
                this.connect()
            }
        }).catch(() => null)
    }
}
