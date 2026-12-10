import { Component, Input, NgZone, OnDestroy, OnInit } from '@angular/core'
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap'
import { NotificationsService } from 'tabby-core'
import { TightVNCFileTransferClient, TightVNCUnsupportedError } from '../tightvncFileTransfer'
import { FileTransferProgress, RemoteFileEntry, VNCFileTransferService } from '../services/vncFileTransfer.service'
import { VNCPasswordService } from '../services/vncPassword.service'

@Component({
    selector: 'vnc-files-modal',
    template: require('./vncFilesModal.component.html'),
    styles: [require('./vncFilesModal.component.css')],
})
export class VNCFilesModalComponent implements OnInit, OnDestroy {
    @Input() host = ''
    @Input() port = 5900
    @Input() vncPassword = ''
    @Input() winAdminUser = ''
    @Input() sshTunnelProfileId: string | null = null
    @Input() pendingFiles: File[] = []

    transport: 'vnc' | 'winrm' | 'sftp' = 'vnc'
    adminUser = ''
    adminPassword = ''
    remotePath = '/C:/Users/Public/Desktop'
    entries: RemoteFileEntry[] = []

    busy = false
    connected = false
    dragOver = false
    statusText = ''
    fallbackNotice = ''
    lastDownloadedPath = ''
    newFolderName = ''
    showNewFolder = false
    transferProgress: FileTransferProgress | null = null

    private vncClient: TightVNCFileTransferClient | null = null

    constructor (
        public activeModal: NgbActiveModal,
        private fileTransfer: VNCFileTransferService,
        private passwordService: VNCPasswordService,
        private notifications: NotificationsService,
        private zone: NgZone,
    ) { }

    async ngOnInit (): Promise<void> {
        const cached = this.fileTransfer.getCachedCredentials(this.host)
        this.adminUser = cached?.user || this.winAdminUser || ''
        this.adminPassword = cached?.password || ''

        this.transport = 'vnc'
        this.remotePath = '/C:/Users/Public/Desktop'
        const vncOk = await this.tryConnectVncAndList()
        if (vncOk) {
            return
        }

        if (this.sshTunnelProfileId && this.fileTransfer.hasOpenSFTP(this.sshTunnelProfileId)) {
            this.transport = 'sftp'
            this.remotePath = '.'
            await this.refresh()
            return
        }

        this.transport = 'winrm'
        this.remotePath = 'C:\\Users\\Public\\Desktop'
        if (this.adminUser && this.adminPassword) {
            await this.refresh()
        }
    }

    ngOnDestroy (): void {
        this.vncClient?.close()
        this.vncClient = null
    }

    private async ensureVncClient (): Promise<TightVNCFileTransferClient> {
        if (this.vncClient) return this.vncClient
        const pw = this.vncPassword || (await this.passwordService.loadPassword(this.host, this.port)) || ''
        this.vncClient = await this.fileTransfer.openTightVNCClient(
            this.host,
            this.port || 5900,
            pw,
            this.sshTunnelProfileId,
        )
        return this.vncClient
    }

    private async tryConnectVncAndList (): Promise<boolean> {
        this.busy = true
        this.statusText = 'Подключение к VNC File Transfer...'
        try {
            const client = await this.ensureVncClient()
            try {
                this.entries = await client.list(this.remotePath)
            } catch {
                this.remotePath = '/'
                this.entries = await client.list('/')
            }
            this.connected = true
            this.fallbackNotice = ''
            this.statusText = `Объектов: ${this.entries.length}`
            if (this.pendingFiles.length > 0) {
                const files = [...this.pendingFiles]
                this.pendingFiles = []
                await this.uploadFiles(files)
            }
            return true
        } catch (err: any) {
            this.vncClient?.close()
            this.vncClient = null
            this.connected = false
            const reason = err instanceof TightVNCUnsupportedError
                ? err.message
                : `VNC File Transfer недоступен (${err?.message || err})`
            this.fallbackNotice = `${reason} — используется резервный режим.`
            this.statusText = ''
            return false
        } finally {
            this.busy = false
        }
    }

    async switchTransport (next: 'vnc' | 'winrm' | 'sftp'): Promise<void> {
        this.transport = next
        this.entries = []
        this.connected = false
        this.fallbackNotice = ''
        if (next === 'vnc') {
            this.remotePath = '/C:/Users/Public/Desktop'
            await this.tryConnectVncAndList()
            return
        }
        this.remotePath = next === 'sftp' ? '.' : 'C:\\Users\\Public\\Desktop'
        if (next === 'sftp' || (this.adminUser && this.adminPassword)) {
            await this.refresh()
        }
    }

    async refresh (): Promise<void> {
        if (this.transport === 'winrm' && (!this.adminUser || !this.adminPassword)) {
            this.notifications.error('Введите имя администратора и пароль')
            return
        }
        this.busy = true
        this.statusText = 'Загрузка списка файлов...'
        try {
            if (this.transport === 'vnc') {
                const client = await this.ensureVncClient()
                this.entries = await client.list(this.remotePath || '/')
            } else if (this.transport === 'sftp') {
                if (!this.sshTunnelProfileId) throw new Error('Не выбран SSH-профиль')
                this.entries = await this.fileTransfer.listSFTP(this.sshTunnelProfileId, this.remotePath || '.')
            } else {
                this.entries = await this.fileTransfer.listWinRM(
                    this.host,
                    { user: this.adminUser, password: this.adminPassword },
                    this.remotePath || 'C:\\',
                )
            }
            this.connected = true
            this.statusText = `Объектов: ${this.entries.length}`
            if (this.pendingFiles.length > 0) {
                const files = [...this.pendingFiles]
                this.pendingFiles = []
                await this.uploadFiles(files)
            }
        } catch (err: any) {
            if (this.transport === 'vnc') {
                this.vncClient?.close()
                this.vncClient = null
            }
            this.statusText = err?.message || String(err)
            this.notifications.error('Ошибка чтения папки', this.statusText)
        } finally {
            this.busy = false
        }
    }

    async openEntry (entry: RemoteFileEntry): Promise<void> {
        if (!entry.isDirectory) return
        this.remotePath = entry.fullPath
        await this.refresh()
    }

    async goUp (): Promise<void> {
        if (this.transport === 'vnc' || this.transport === 'sftp') {
            const p = (this.remotePath || '/').replace(/\/+$/, '')
            if (!p || p === '.' || p === '/') {
                this.remotePath = '/'
            } else {
                const idx = p.lastIndexOf('/')
                this.remotePath = idx > 0 ? p.slice(0, idx) : '/'
            }
        } else {
            const p = (this.remotePath || 'C:\\').replace(/\\+$/, '')
            if (/^[A-Za-z]:$/.test(p)) return
            const idx = p.lastIndexOf('\\')
            if (idx >= 2) {
                const parent = p.slice(0, idx)
                this.remotePath = /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent
            }
        }
        await this.refresh()
    }

    async navigateTo (pathStr: string): Promise<void> {
        this.remotePath = pathStr
        await this.refresh()
    }

    async onFileInputChange (event: Event): Promise<void> {
        const input = event.target as HTMLInputElement
        const files = input.files ? Array.from(input.files) : []
        input.value = ''
        if (this.busy) {
            this.notifications.info('Дождитесь завершения текущей передачи')
            return
        }
        if (files.length > 0) {
            await this.uploadFiles(files)
        }
    }

    onDragOver (event: DragEvent): void {
        event.preventDefault()
        event.stopPropagation()
        this.dragOver = true
    }

    onDragLeave (event: DragEvent): void {
        event.preventDefault()
        event.stopPropagation()
        this.dragOver = false
    }

    async onDrop (event: DragEvent): Promise<void> {
        event.preventDefault()
        event.stopPropagation()
        this.dragOver = false
        if (this.busy) {
            this.notifications.info('Дождитесь завершения текущей передачи')
            return
        }
        const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : []
        if (files.length > 0) {
            await this.uploadFiles(files)
        }
    }

    async uploadFiles (files: File[]): Promise<void> {
        if (this.transport === 'winrm' && (!this.adminUser || !this.adminPassword)) {
            this.pendingFiles = [...this.pendingFiles, ...files]
            this.notifications.info('Введите учётные данные', 'Пароль нужен для отправки файлов по WinRM.')
            return
        }
        this.busy = true
        let okCount = 0
        const onProgress = (p: FileTransferProgress) => {
            this.zone.run(() => {
                this.transferProgress = p
                this.statusText = `Отправка: ${p.fileName} (${p.percent}%)`
            })
        }
        try {
            for (const file of files) {
                this.statusText = `Отправка: ${file.name}...`
                const resolved = await this.fileTransfer.resolveLocalFilePath(file)
                try {
                    if (this.transport === 'vnc') {
                        const client = await this.ensureVncClient()
                        await client.upload(resolved.path, this.remotePath || '/', onProgress)
                    } else if (this.transport === 'sftp') {
                        await this.fileTransfer.uploadSFTP(this.sshTunnelProfileId!, resolved.path, this.remotePath || '.', onProgress)
                    } else {
                        await this.fileTransfer.uploadWinRM(
                            this.host,
                            { user: this.adminUser, password: this.adminPassword },
                            resolved.path,
                            this.remotePath || 'C:\\',
                            onProgress,
                        )
                    }
                    okCount++
                } finally {
                    resolved.cleanup?.()
                }
            }
            this.notifications.info('Файлы отправлены', `Загружено файлов: ${okCount}`)
            await this.refresh()
        } catch (err: any) {
            this.statusText = err?.message || String(err)
            this.notifications.error('Ошибка отправки файла', this.statusText)
        } finally {
            this.transferProgress = null
            this.busy = false
        }
    }

    async downloadEntry (entry: RemoteFileEntry): Promise<void> {
        if (entry.isDirectory) return
        this.busy = true
        this.statusText = `Скачивание: ${entry.name}...`
        const onProgress = (p: FileTransferProgress) => {
            this.zone.run(() => {
                this.transferProgress = p
                this.statusText = `Скачивание: ${p.fileName} (${p.percent}%)`
            })
        }
        try {
            const destDir = this.fileTransfer.getDownloadsDir()
            let saved: string
            if (this.transport === 'vnc') {
                const client = await this.ensureVncClient()
                saved = await client.download(entry.fullPath, destDir, entry.size, onProgress)
            } else if (this.transport === 'sftp') {
                saved = await this.fileTransfer.downloadSFTP(this.sshTunnelProfileId!, entry.fullPath, destDir, onProgress)
            } else {
                saved = await this.fileTransfer.downloadWinRM(
                    this.host,
                    { user: this.adminUser, password: this.adminPassword },
                    entry.fullPath,
                    destDir,
                    onProgress,
                )
            }
            this.lastDownloadedPath = saved
            this.statusText = `Сохранено в Загрузки: ${entry.name}`
            this.notifications.info('Файл скачан', saved)
        } catch (err: any) {
            this.statusText = err?.message || String(err)
            this.notifications.error('Ошибка скачивания', this.statusText)
        } finally {
            this.transferProgress = null
            this.busy = false
        }
    }

    async createFolder (): Promise<void> {
        const name = this.newFolderName.trim()
        if (!name) return
        this.busy = true
        try {
            if (this.transport === 'vnc') {
                const client = await this.ensureVncClient()
                await client.mkdir(this.remotePath || '/', name)
            } else if (this.transport === 'sftp') {
                await this.fileTransfer.mkdirSFTP(this.sshTunnelProfileId!, this.remotePath || '.', name)
            } else {
                await this.fileTransfer.mkdirWinRM(
                    this.host,
                    { user: this.adminUser, password: this.adminPassword },
                    this.remotePath || 'C:\\',
                    name,
                )
            }
            this.newFolderName = ''
            this.showNewFolder = false
            await this.refresh()
        } catch (err: any) {
            this.notifications.error('Не удалось создать папку', err?.message || String(err))
        } finally {
            this.busy = false
        }
    }

    openLastDownloaded (): void {
        if (this.lastDownloadedPath) {
            this.fileTransfer.openInExplorer(this.lastDownloadedPath)
        }
    }

    formatSize (bytes: number): string {
        if (!bytes) return '0 Б'
        if (bytes < 1024) return `${bytes} Б`
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`
    }
}