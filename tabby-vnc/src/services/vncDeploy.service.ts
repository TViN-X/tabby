import { spawn } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, LogService, Logger, SplitTabComponent } from 'tabby-core'
import { SSHTabComponent } from 'tabby-ssh'
import {
    buildLinuxX11VncScript,
    buildOneShotPowerShellCommand,
    buildUltraVncInstallScript,
} from '../vncDeployScripts'

@Injectable({ providedIn: 'root' })
export class VNCDeployService {
    private logger: Logger

    constructor (
        private app: AppService,
        logService: LogService,
    ) {
        this.logger = logService.create('vnc-deploy')
    }

    getBundledInstallerPath (): string | null {
        const msi = path.resolve(__dirname, '..', 'vendor', 'tightvnc-setup-64bit.msi')
        if (fs.existsSync(msi)) return msi
        const exe = path.resolve(__dirname, '..', 'vendor', 'UltraVNC_x64_Setup.exe')
        return fs.existsSync(exe) ? exe : null
    }

    openBundledInstallerFolder (): boolean {
        const installerPath = this.getBundledInstallerPath()
        if (!installerPath) {
            return false
        }
        const child = spawn('explorer.exe', ['/select,', installerPath], {
            detached: true,
            stdio: 'ignore',
        })
        child.unref()
        return true
    }

    getOneShotCommand (password: string, port = 5900, installerUrl?: string): string {
        return buildOneShotPowerShellCommand({ password, port, installerUrl })
    }

    async deployViaWinRM (options: {
        host: string
        adminUser: string
        adminPassword: string
        vncPassword: string
        port?: number
        localInstallerPath?: string
        installerUrl?: string
        onLog?: (line: string) => void
    }): Promise<void> {
        const localExe = (options.localInstallerPath && fs.existsSync(options.localInstallerPath))
            ? options.localInstallerPath
            : this.getBundledInstallerPath()

        if (!localExe && !options.installerUrl) {
            throw new Error('Локальный офлайн-установщик UltraVNC не найден в папке плагина vendor/UltraVNC_x64_Setup.exe')
        }

        const innerScript = buildUltraVncInstallScript({
            password: options.vncPassword,
            port: options.port,
            localInstallerPath: localExe ? '__ENV__' : undefined,
            installerUrl: localExe ? undefined : options.installerUrl,
        })
        const innerB64 = Buffer.from(innerScript, 'utf16le').toString('base64')

        const remoteFileName = `VNC_Setup${localExe ? (path.extname(localExe) || '.msi') : '.exe'}`
        const outerScript = localExe
            ? [
                "$ErrorActionPreference = 'Stop'",
                '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
                '$OutputEncoding = [System.Text.Encoding]::UTF8',
                '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
                '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
                '$session = New-PSSession -ComputerName $env:TABBY_WINRM_HOST -Credential $cred',
                '$remoteTemp = $null',
                'try {',
                '  $remoteTemp = Invoke-Command -Session $session -ScriptBlock { $d = Join-Path $env:TEMP ("tabby-uvnc-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory -Force -Path $d | Out-Null; $d }',
                '  Write-Host "Копирование офлайн-установщика VNC на $env:TABBY_WINRM_HOST..."',
                `  Copy-Item -Path $env:TABBY_UVNC_LOCAL_EXE -Destination (Join-Path $remoteTemp "${remoteFileName}") -ToSession $session -Force`,
                '  Write-Host "Запуск тихой установки VNC-сервера..."',
                `  Invoke-Command -Session $session -ArgumentList $env:TABBY_UVNC_B64, $remoteTemp, "${remoteFileName}" -ScriptBlock {`,
                '    param($b64, $dir, $fileName)',
                '    $env:TABBY_UVNC_LOCAL_EXE = Join-Path $dir $fileName',
                '    powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand $b64',
                '  }',
                '} finally {',
                '  if ($remoteTemp) {',
                '    try { Invoke-Command -Session $session -ArgumentList $remoteTemp -ScriptBlock { param($d) Remove-Item -Recurse -Force $d -ErrorAction SilentlyContinue } } catch {}',
                '  }',
                '  if ($session) { Remove-PSSession $session -ErrorAction SilentlyContinue }',
                '}',
            ].join('\n')
            : [
                "$ErrorActionPreference = 'Stop'",
                '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
                '$OutputEncoding = [System.Text.Encoding]::UTF8',
                '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
                '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
                '$cmd = "powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand $env:TABBY_UVNC_B64"',
                'Invoke-Command -ComputerName $env:TABBY_WINRM_HOST -Credential $cred -ScriptBlock { param($c) cmd.exe /c $c } -ArgumentList $cmd',
            ].join('\n')

        await new Promise<void>((resolve, reject) => {
            const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', outerScript], {
                env: {
                    ...process.env,
                    TABBY_WINRM_HOST: options.host,
                    TABBY_WINRM_USER: options.adminUser,
                    TABBY_WINRM_PASS: options.adminPassword,
                    TABBY_UVNC_B64: innerB64,
                    ...(localExe ? { TABBY_UVNC_LOCAL_EXE: localExe } : {}),
                },
            })

            let combined = ''
            child.stdout.on('data', d => {
                const text = d.toString('utf8')
                combined += text
                options.onLog?.(text)
            })
            child.stderr.on('data', d => {
                const text = d.toString('utf8')
                combined += text
                options.onLog?.(text)
            })
            child.on('error', err => reject(err))
            child.on('close', code => {
                if (code === 0 && combined.includes('TABBY_VNC_INSTALL_OK')) {
                    resolve()
                } else {
                    reject(new Error(`WinRM завершился с кодом ${code}: ${combined.slice(-300)}`))
                }
            })
        })
    }

    private findOpenSSHTab (profileId: string): SSHTabComponent | null {
        const walk = (t: BaseTabComponent): SSHTabComponent | null => {
            if (!t) return null
            const split = t as unknown as SplitTabComponent
            if (typeof split.getAllTabs === 'function') {
                for (const child of split.getAllTabs()) {
                    const found = walk(child)
                    if (found) return found
                }
                return null
            }
            const sshTab = t as SSHTabComponent
            if (sshTab.profile?.type === 'ssh' && sshTab.profile?.id === profileId && sshTab.sshSession?.open) {
                return sshTab
            }
            return null
        }
        for (const tab of this.app.tabs || []) {
            const found = walk(tab)
            if (found) return found
        }
        return null
    }

    async deployViaSSH (options: {
        sshProfileId: string
        targetOs: 'windows' | 'linux'
        vncPassword: string
        port?: number
        localInstallerPath?: string
        installerUrl?: string
        onLog?: (line: string) => void
    }): Promise<void> {
        const sshTab = this.findOpenSSHTab(options.sshProfileId)
        if (!sshTab?.sshSession?.ssh) {
            throw new Error('Сначала откройте выбранную SSH-вкладку')
        }

        let remoteLocalExe: string | undefined
        const localExe = (options.localInstallerPath && fs.existsSync(options.localInstallerPath))
            ? options.localInstallerPath
            : this.getBundledInstallerPath()

        if (options.targetOs === 'windows' && localExe && typeof (sshTab.sshSession as any).openSFTP === 'function') {
            try {
                options.onLog?.('Копирование офлайн-установщика UltraVNC по SFTP...\n')
                const sftp = await (sshTab.sshSession as any).openSFTP()
                const ext = path.extname(localExe) || '.msi'
                const remoteName = `tabby-vnc-${Date.now()}${ext}`
                const sftpPath = `/Windows/Temp/${remoteName}`
                await sftp.upload(localExe, sftpPath)
                remoteLocalExe = `C:\\Windows\\Temp\\${remoteName}`
            } catch (err: any) {
                this.logger.warn('SFTP upload failed, falling back to URL:', err)
            }
        }

        const command = options.targetOs === 'windows'
            ? buildOneShotPowerShellCommand({
                password: options.vncPassword,
                port: options.port,
                localInstallerPath: remoteLocalExe,
                installerUrl: remoteLocalExe ? undefined : options.installerUrl,
            })
            : buildLinuxX11VncScript(options.vncPassword, options.port)

        const client = sshTab.sshSession.ssh
        const ch = await client.activateChannel(await client.openSessionChannel())
        const decoder = new TextDecoder('utf-8')

        await new Promise<void>((resolve, reject) => {
            let stdout = ''
            let stderr = ''
            let settled = false
            const subs: Array<{ unsubscribe: () => void }> = []

            const cleanup = () => {
                clearTimeout(timer)
                for (const s of subs) {
                    try { s.unsubscribe() } catch { /* ignore */ }
                }
                try { ch.close() } catch { /* ignore */ }
            }

            const finish = () => {
                if (settled) return
                settled = true
                cleanup()
                if (stdout.includes('TABBY_VNC_INSTALL_OK')) {
                    resolve()
                } else {
                    reject(new Error((stderr || stdout || 'Установка не завершилась').slice(-300)))
                }
            }

            const timer = setTimeout(() => {
                if (settled) return
                settled = true
                cleanup()
                reject(new Error('Таймаут установки VNC по SSH (120с)'))
            }, 120000)

            if (ch.data$) {
                subs.push(ch.data$.subscribe({
                    next: (chunk: any) => {
                        const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : decoder.decode(chunk, { stream: true })
                        stdout += text
                        options.onLog?.(text)
                        if (stdout.includes('TABBY_VNC_INSTALL_OK')) {
                            finish()
                        }
                    },
                    error: (err: any) => {
                        if (!settled) {
                            settled = true
                            cleanup()
                            reject(err)
                        }
                    },
                    complete: () => setTimeout(finish, 200),
                }))
            }

            if (ch.extendedData$) {
                subs.push(ch.extendedData$.subscribe({
                    next: (chunk: any) => {
                        const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : decoder.decode(chunk, { stream: true })
                        stderr += text
                        options.onLog?.(text)
                    },
                }))
            }

            if (ch.closed$) {
                subs.push(ch.closed$.subscribe(() => setTimeout(finish, 200)))
            }

            const execPromise = typeof ch.requestExec === 'function' ? ch.requestExec(command) : ch.exec(command)
            execPromise.catch((err: any) => {
                if (!settled) {
                    settled = true
                    cleanup()
                    reject(err)
                }
            })
        })
    }
}
