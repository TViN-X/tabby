import { spawn } from 'child_process'
import * as fs from 'fs'
import * as net from 'net'
import * as os from 'os'
import * as path from 'path'
import { Duplex } from 'stream'
import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, LogService, Logger, SplitTabComponent } from 'tabby-core'
import { SSHTabComponent } from 'tabby-ssh'
import { TightVNCFileTransferClient } from '../tightvncFileTransfer'
import { TightVNCClipboardChannel } from '../tightvncClipboard'

export interface RemoteFileEntry {
    name: string
    fullPath: string
    isDirectory: boolean
    size: number
    modified: string
}

export interface WinRMCredentials {
    user: string
    password: string
}

export interface FileTransferProgress {
    fileName: string
    transferred: number
    total: number
    percent: number
}

@Injectable({ providedIn: 'root' })
export class VNCFileTransferService {
    private logger: Logger
    private winrmCreds = new Map<string, WinRMCredentials>()

    constructor (
        private app: AppService,
        logService: LogService,
    ) {
        this.logger = logService.create('vnc-files')
    }

    private async openRawVncStream (
        host: string,
        port: number,
        sshTunnelProfileId: string | null,
    ): Promise<Duplex> {
        if (sshTunnelProfileId) {
            const sshTab = this.findOpenSSHTab(sshTunnelProfileId)
            if (!sshTab?.sshSession?.ssh) {
                throw new Error('Откройте SSH-вкладку для туннеля VNC')
            }
            const ch = await sshTab.sshSession.ssh.openTCPForwardChannel(host, port)
            const stream = new Duplex({
                read () { /* data pushed via ch.data$ */ },
                write (chunk, _enc, cb) {
                    try {
                        ch.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
                        cb()
                    } catch (e: any) {
                        cb(e)
                    }
                },
                destroy (_err, cb) {
                    try { ch.close() } catch { /* ignore */ }
                    cb(null)
                },
            })
            ch.data$?.subscribe({
                next: (d: any) => stream.push(Buffer.isBuffer(d) ? d : Buffer.from(d)),
                error: (err: any) => stream.destroy(err),
                complete: () => stream.push(null),
            })
            ch.closed$?.subscribe(() => stream.push(null))
            return stream
        }

        return new Promise<net.Socket>((resolve, reject) => {
            const sock = net.connect({ host, port })
            const onErr = (err: Error) => {
                sock.removeListener('connect', onConn)
                reject(err)
            }
            const onConn = () => {
                sock.removeListener('error', onErr)
                resolve(sock)
            }
            sock.once('error', onErr)
            sock.once('connect', onConn)
        })
    }

    async openTightVNCClient (
        host: string,
        port: number,
        password: string,
        sshTunnelProfileId: string | null,
    ): Promise<TightVNCFileTransferClient> {
        const stream = await this.openRawVncStream(host, port, sshTunnelProfileId)
        const client = new TightVNCFileTransferClient()
        try {
            await client.connect(stream, password)
            return client
        } catch (err) {
            client.close()
            throw err
        }
    }

    async openTightVNCClipboardChannel (
        host: string,
        port: number,
        password: string,
        sshTunnelProfileId: string | null,
    ): Promise<TightVNCClipboardChannel | null> {
        const channel = new TightVNCClipboardChannel()
        try {
            const stream = await this.openRawVncStream(host, port, sshTunnelProfileId)
            const ok = await channel.connect(stream, password)
            if (!ok) {
                channel.close()
                return null
            }
            return channel
        } catch {
            channel.close()
            return null
        }
    }

    getCachedCredentials (host: string): WinRMCredentials | null {
        return this.winrmCreds.get(host) ?? null
    }

    setCachedCredentials (host: string, creds: WinRMCredentials): void {
        if (host && creds.user && creds.password) {
            this.winrmCreds.set(host, { user: creds.user, password: creds.password })
        }
    }

    getDownloadsDir (): string {
        const dir = path.join(os.homedir(), 'Downloads')
        fs.mkdirSync(dir, { recursive: true })
        return dir
    }

    openInExplorer (filePath: string): void {
        if (!filePath) return
        const child = spawn('explorer.exe', ['/select,', filePath], {
            detached: true,
            stdio: 'ignore',
        })
        child.unref()
    }

    async resolveLocalFilePath (file: File): Promise<{ path: string; cleanup?: () => void }> {
        const directPath = (file as any).path
        if (typeof directPath === 'string' && directPath.length > 0 && fs.existsSync(directPath)) {
            return { path: directPath }
        }
        try {
            const electron = (globalThis as any).require?.('electron')
            const webUtilsPath = electron?.webUtils?.getPathForFile?.(file)
            if (typeof webUtilsPath === 'string' && webUtilsPath.length > 0 && fs.existsSync(webUtilsPath)) {
                return { path: webUtilsPath }
            }
        } catch {
            // ignore
        }

        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tabby-vnc-upload-'))
        const tempFile = path.join(tempDir, file.name || 'file.bin')
        const buf = Buffer.from(await file.arrayBuffer())
        fs.writeFileSync(tempFile, buf)
        return {
            path: tempFile,
            cleanup: () => {
                try { fs.rmSync(tempDir, { recursive: true, force: true }) } catch { /* ignore */ }
            },
        }
    }

    private runPowerShell (
        script: string,
        extraEnv: Record<string, string>,
        onLine?: (line: string) => void,
    ): Promise<string> {
        const fullScript = [
            "$ErrorActionPreference = 'Stop'",
            '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
            '$OutputEncoding = [System.Text.Encoding]::UTF8',
            script,
        ].join('\n')

        return new Promise((resolve, reject) => {
            const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', fullScript], {
                env: {
                    ...process.env,
                    ...extraEnv,
                },
            })
            let stdout = ''
            let stderr = ''
            let lineBuf = ''
            child.stdout.on('data', d => {
                const chunk = d.toString('utf8')
                stdout += chunk
                if (onLine) {
                    lineBuf += chunk
                    const lines = lineBuf.split(/\r?\n/)
                    lineBuf = lines.pop() || ''
                    for (const line of lines) {
                        if (line) onLine(line)
                    }
                }
            })
            child.stderr.on('data', d => { stderr += d.toString('utf8') })
            child.on('error', err => reject(err))
            child.on('close', code => {
                if (onLine && lineBuf) {
                    onLine(lineBuf)
                }
                if (code === 0) {
                    resolve(stdout)
                } else {
                    reject(new Error((stderr || stdout || `PowerShell завершился с кодом ${code}`).trim().slice(-400)))
                }
            })
        })
    }

    async listWinRM (host: string, creds: WinRMCredentials, remoteDir: string): Promise<RemoteFileEntry[]> {
        const script = [
            '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
            '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
            '$res = Invoke-Command -ComputerName $env:TABBY_WINRM_HOST -Credential $cred -ArgumentList $env:TABBY_REMOTE_DIR -ScriptBlock {',
            '  param($dir)',
            '  if (-not (Test-Path -LiteralPath $dir)) { throw "Папка не найдена: $dir" }',
            '  $items = Get-ChildItem -LiteralPath $dir -Force -ErrorAction Stop | ForEach-Object {',
            '    [PSCustomObject]@{',
            '      name = $_.Name',
            '      fullPath = $_.FullName',
            '      isDirectory = [bool]$_.PSIsContainer',
            '      size = if ($_.PSIsContainer) { 0 } else { [int64]$_.Length }',
            '      modified = $_.LastWriteTime.ToString("yyyy-MM-dd HH:mm")',
            '    }',
            '  }',
            '  if ($null -eq $items) { "[]" } else { @($items) | ConvertTo-Json -Compress -Depth 2 }',
            '}',
            'Write-Output $res',
        ].join('\n')

        const out = await this.runPowerShell(script, {
            TABBY_WINRM_HOST: host,
            TABBY_WINRM_USER: creds.user,
            TABBY_WINRM_PASS: creds.password,
            TABBY_REMOTE_DIR: remoteDir,
        })

        const trimmed = out.trim()
        if (!trimmed) return []
        const parsed = JSON.parse(trimmed)
        const list: RemoteFileEntry[] = Array.isArray(parsed) ? parsed : [parsed]
        this.setCachedCredentials(host, creds)
        return list.sort((a, b) => {
            if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
            return a.name.localeCompare(b.name, 'ru')
        })
    }

    async uploadWinRM (
        host: string,
        creds: WinRMCredentials,
        localPath: string,
        remoteDir: string,
        onProgress?: (p: FileTransferProgress) => void,
    ): Promise<void> {
        const fileName = path.basename(localPath)
        const script = [
            '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
            '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
            '$session = New-PSSession -ComputerName $env:TABBY_WINRM_HOST -Credential $cred',
            '$fs = $null',
            '$completed = $false',
            'try {',
            '  $dest = Join-Path $env:TABBY_REMOTE_DIR $env:TABBY_FILE_NAME',
            '  $part = "$dest.tabby.part"',
            '  $fs = [System.IO.File]::Open($env:TABBY_LOCAL_PATH, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)',
            '  $total = [int64]$fs.Length',
            '  Invoke-Command -Session $session -ArgumentList $part, $dest -ScriptBlock {',
            '    param($p, $d)',
            '    $script:tabbyPart = $p',
            '    $script:tabbyDest = $d',
            '    $dir = Split-Path -Parent $p',
            '    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }',
            '    $script:tabbyFs = [System.IO.File]::Open($p, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)',
            '  }',
            '  Write-Host "TABBY_PROGRESS:0:$total"',
            '  $chunkSize = 196608',
            '  $buf = New-Object byte[] $chunkSize',
            '  [int64]$sent = 0',
            '  while (($read = $fs.Read($buf, 0, $chunkSize)) -gt 0) {',
            '    if ($read -eq $chunkSize) {',
            '      $slice = $buf',
            '    } else {',
            '      $slice = New-Object byte[] $read',
            '      [Array]::Copy($buf, 0, $slice, 0, $read)',
            '    }',
            '    Invoke-Command -Session $session -ArgumentList (,$slice) -ScriptBlock { param($b) $script:tabbyFs.Write($b, 0, $b.Length) }',
            '    $sent += $read',
            '    Write-Host "TABBY_PROGRESS:${sent}:${total}"',
            '  }',
            '  Invoke-Command -Session $session -ScriptBlock {',
            '    if ($script:tabbyFs) { $script:tabbyFs.Close(); $script:tabbyFs.Dispose(); $script:tabbyFs = $null }',
            '    Move-Item -LiteralPath $script:tabbyPart -Destination $script:tabbyDest -Force',
            '  }',
            '  $completed = $true',
            '} finally {',
            '  if ($fs) { $fs.Close(); $fs.Dispose() }',
            '  if ($session) {',
            '    if (-not $completed) {',
            '      try {',
            '        Invoke-Command -Session $session -ScriptBlock {',
            '          if ($script:tabbyFs) { $script:tabbyFs.Close(); $script:tabbyFs.Dispose(); $script:tabbyFs = $null }',
            '          if ($script:tabbyPart -and (Test-Path -LiteralPath $script:tabbyPart)) { Remove-Item -LiteralPath $script:tabbyPart -Force -ErrorAction SilentlyContinue }',
            '        }',
            '      } catch {}',
            '    }',
            '    Remove-PSSession $session -ErrorAction SilentlyContinue',
            '  }',
            '}',
        ].join('\n')

        await this.runPowerShell(script, {
            TABBY_WINRM_HOST: host,
            TABBY_WINRM_USER: creds.user,
            TABBY_WINRM_PASS: creds.password,
            TABBY_LOCAL_PATH: localPath,
            TABBY_REMOTE_DIR: remoteDir,
            TABBY_FILE_NAME: fileName,
        }, line => {
            if (onProgress && line.startsWith('TABBY_PROGRESS:')) {
                const [, sentStr, totalStr] = line.split(':')
                const transferred = Number(sentStr) || 0
                const total = Number(totalStr) || 0
                const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 100
                onProgress({ fileName, transferred, total, percent })
            }
        })
        this.setCachedCredentials(host, creds)
    }

    async downloadWinRM (
        host: string,
        creds: WinRMCredentials,
        remotePath: string,
        localDestDir: string,
        onProgress?: (p: FileTransferProgress) => void,
    ): Promise<string> {
        const fileName = path.basename(remotePath.replace(/\\/g, path.sep))
        const localFilePath = path.join(localDestDir, fileName)
        const script = [
            '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
            '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
            '$session = New-PSSession -ComputerName $env:TABBY_WINRM_HOST -Credential $cred',
            '$localFs = $null',
            '$part = "$env:TABBY_LOCAL_FILE.tabby.part"',
            '$completed = $false',
            'try {',
            '  $total = [int64](Invoke-Command -Session $session -ArgumentList $env:TABBY_REMOTE_PATH -ScriptBlock {',
            '    param($p)',
            '    $script:tabbyDlFs = [System.IO.File]::Open($p, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)',
            '    [int64]$script:tabbyDlFs.Length',
            '  })',
            '  $localFs = [System.IO.File]::Open($part, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)',
            '  Write-Host "TABBY_PROGRESS:0:$total"',
            '  [int64]$received = 0',
            '  while ($true) {',
            '    $b64 = Invoke-Command -Session $session -ScriptBlock {',
            '      $buf = New-Object byte[] 196608',
            '      $r = $script:tabbyDlFs.Read($buf, 0, $buf.Length)',
            '      if ($r -le 0) { "" } else { [Convert]::ToBase64String($buf, 0, $r) }',
            '    }',
            '    if (-not $b64) { break }',
            '    $bytes = [Convert]::FromBase64String($b64)',
            '    $localFs.Write($bytes, 0, $bytes.Length)',
            '    $received += $bytes.Length',
            '    Write-Host "TABBY_PROGRESS:${received}:${total}"',
            '  }',
            '  $localFs.Close(); $localFs.Dispose(); $localFs = $null',
            '  Move-Item -LiteralPath $part -Destination $env:TABBY_LOCAL_FILE -Force',
            '  $completed = $true',
            '} finally {',
            '  if ($localFs) { $localFs.Close(); $localFs.Dispose() }',
            '  if (-not $completed -and (Test-Path -LiteralPath $part)) { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }',
            '  if ($session) {',
            '    try { Invoke-Command -Session $session -ScriptBlock { if ($script:tabbyDlFs) { $script:tabbyDlFs.Close(); $script:tabbyDlFs.Dispose(); $script:tabbyDlFs = $null } } } catch {}',
            '    Remove-PSSession $session -ErrorAction SilentlyContinue',
            '  }',
            '}',
        ].join('\n')

        await this.runPowerShell(script, {
            TABBY_WINRM_HOST: host,
            TABBY_WINRM_USER: creds.user,
            TABBY_WINRM_PASS: creds.password,
            TABBY_REMOTE_PATH: remotePath,
            TABBY_LOCAL_FILE: localFilePath,
        }, line => {
            if (onProgress && line.startsWith('TABBY_PROGRESS:')) {
                const [, recStr, totalStr] = line.split(':')
                const transferred = Number(recStr) || 0
                const total = Number(totalStr) || 0
                const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 100
                onProgress({ fileName, transferred, total, percent })
            }
        })
        this.setCachedCredentials(host, creds)
        return localFilePath
    }

    async mkdirWinRM (host: string, creds: WinRMCredentials, remoteDir: string, folderName: string): Promise<void> {
        const script = [
            '$sec = ConvertTo-SecureString $env:TABBY_WINRM_PASS -AsPlainText -Force',
            '$cred = New-Object System.Management.Automation.PSCredential($env:TABBY_WINRM_USER, $sec)',
            'Invoke-Command -ComputerName $env:TABBY_WINRM_HOST -Credential $cred -ArgumentList $env:TABBY_REMOTE_DIR, $env:TABBY_FOLDER_NAME -ScriptBlock {',
            '  param($dir, $name)',
            '  New-Item -ItemType Directory -Force -Path (Join-Path $dir $name) | Out-Null',
            '}',
        ].join('\n')

        await this.runPowerShell(script, {
            TABBY_WINRM_HOST: host,
            TABBY_WINRM_USER: creds.user,
            TABBY_WINRM_PASS: creds.password,
            TABBY_REMOTE_DIR: remoteDir,
            TABBY_FOLDER_NAME: folderName,
        })
    }

    private findOpenSSHTab (profileId: string | null): SSHTabComponent | null {
        if (!profileId) return null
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

    hasOpenSFTP (sshProfileId: string | null): boolean {
        const tab = this.findOpenSSHTab(sshProfileId)
        return !!(tab?.sshSession && typeof (tab.sshSession as any).openSFTP === 'function')
    }

    private async getSFTP (sshProfileId: string): Promise<any> {
        const tab = this.findOpenSSHTab(sshProfileId)
        if (!tab?.sshSession || typeof (tab.sshSession as any).openSFTP !== 'function') {
            throw new Error('Откройте SSH-вкладку для работы по SFTP')
        }
        return (tab.sshSession as any).openSFTP()
    }

    async listSFTP (sshProfileId: string, remoteDir: string): Promise<RemoteFileEntry[]> {
        const sftp = await this.getSFTP(sshProfileId)
        const items: any[] = await sftp.readdir(remoteDir)
        const base = remoteDir.endsWith('/') ? remoteDir : `${remoteDir}/`
        const list: RemoteFileEntry[] = items
            .filter(i => i.name !== '.' && i.name !== '..')
            .map(i => ({
                name: i.name,
                fullPath: `${base}${i.name}`,
                isDirectory: !!i.isDirectory,
                size: Number(i.size || 0),
                modified: i.modified ? new Date(i.modified).toLocaleString('ru-RU') : '',
            }))
        return list.sort((a, b) => {
            if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
            return a.name.localeCompare(b.name, 'ru')
        })
    }

    async uploadSFTP (
        sshProfileId: string,
        localPath: string,
        remoteDir: string,
        onProgress?: (p: FileTransferProgress) => void,
    ): Promise<void> {
        const sftp = await this.getSFTP(sshProfileId)
        const fileName = path.basename(localPath)
        const total = fs.existsSync(localPath) ? fs.statSync(localPath).size : 0
        onProgress?.({ fileName, transferred: 0, total, percent: 0 })
        const base = remoteDir.endsWith('/') ? remoteDir : `${remoteDir}/`
        await sftp.upload(localPath, `${base}${fileName}`)
        onProgress?.({ fileName, transferred: total, total, percent: 100 })
    }

    async downloadSFTP (
        sshProfileId: string,
        remotePath: string,
        localDestDir: string,
        onProgress?: (p: FileTransferProgress) => void,
    ): Promise<string> {
        const sftp = await this.getSFTP(sshProfileId)
        const fileName = path.posix.basename(remotePath)
        const localFilePath = path.join(localDestDir, fileName)
        onProgress?.({ fileName, transferred: 0, total: 0, percent: 0 })
        await sftp.download(remotePath, localFilePath)
        const total = fs.existsSync(localFilePath) ? fs.statSync(localFilePath).size : 0
        onProgress?.({ fileName, transferred: total, total, percent: 100 })
        return localFilePath
    }

    async mkdirSFTP (sshProfileId: string, remoteDir: string, folderName: string): Promise<void> {
        const sftp = await this.getSFTP(sshProfileId)
        const base = remoteDir.endsWith('/') ? remoteDir : `${remoteDir}/`
        await sftp.mkdir(`${base}${folderName}`)
    }
}