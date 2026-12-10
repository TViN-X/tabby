import * as fs from 'fs'
import * as path from 'path'
import { Duplex } from 'stream'
import * as zlib from 'zlib'
import { vncEncryptChallenge } from './vncDes'

export class TightVNCUnsupportedError extends Error {
    constructor (message: string) {
        super(message)
        this.name = 'TightVNCUnsupportedError'
    }
}

export interface TightVNCFileEntry {
    name: string
    fullPath: string
    isDirectory: boolean
    size: number
    modified: string
}

export interface TightVNCProgress {
    fileName: string
    transferred: number
    total: number
    percent: number
}

const FT_MSG = {
    FILE_LIST_REQUEST: 0xFC000102,
    FILE_LIST_REPLY: 0xFC000103,
    UPLOAD_START_REQUEST: 0xFC000106,
    UPLOAD_START_REPLY: 0xFC000107,
    UPLOAD_DATA_REQUEST: 0xFC000108,
    UPLOAD_DATA_REPLY: 0xFC000109,
    UPLOAD_END_REQUEST: 0xFC00010A,
    UPLOAD_END_REPLY: 0xFC00010B,
    DOWNLOAD_START_REQUEST: 0xFC00010C,
    DOWNLOAD_START_REPLY: 0xFC00010D,
    DOWNLOAD_DATA_REQUEST: 0xFC00010E,
    DOWNLOAD_DATA_REPLY: 0xFC00010F,
    DOWNLOAD_END_REPLY: 0xFC000110,
    MKDIR_REQUEST: 0xFC000111,
    MKDIR_REPLY: 0xFC000112,
    LAST_REQUEST_FAILED_REPLY: 0xFC000119,
} as const

const CHUNK_SIZE = 65536

export class TightVNCFileTransferClient {
    private stream: Duplex | null = null
    private buf: Buffer = Buffer.alloc(0)
    private waiters: Array<{ need: number; resolve: () => void; reject: (err: Error) => void }> = []
    private closed = false
    private closeError: Error | null = null

    async connect (stream: Duplex, password: string): Promise<void> {
        this.stream = stream
        this.buf = Buffer.alloc(0)
        this.closed = false
        this.closeError = null

        stream.on('data', (chunk: Buffer) => {
            this.buf = Buffer.concat([this.buf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)])
            this.flushWaiters()
        })
        stream.on('error', (err: Error) => {
            this.failAll(err)
        })
        stream.on('close', () => {
            this.failAll(new Error('VNC-соединение для передачи файлов закрыто'))
        })

        // 1. RFB version handshake
        await this.readExact(12)
        this.write(Buffer.from('RFB 003.008\n', 'ascii'))

        // 2. Security types
        const secCount = await this.readUInt8()
        if (secCount === 0) {
            const reason = await this.readUTF8()
            throw new Error(reason || 'VNC-сервер отклонил подключение')
        }
        const secTypes = await this.readExact(secCount)
        if (!secTypes.includes(16)) {
            throw new TightVNCUnsupportedError('VNC-сервер не поддерживает TightVNC File Transfer (нет типа безопасности 16)')
        }
        this.write(Buffer.from([16]))

        // 3. Tight tunnels
        const numTunnels = await this.readUInt32()
        if (numTunnels > 0) {
            await this.readExact(numTunnels * 16)
            const zero = Buffer.alloc(4)
            zero.writeUInt32BE(0, 0)
            this.write(zero)
        }

        // 4. Tight auth
        const numAuth = await this.readUInt32()
        const authCodes: number[] = []
        for (let i = 0; i < numAuth; i++) {
            const cap = await this.readExact(16)
            authCodes.push(cap.readUInt32BE(0))
        }
        if (numAuth > 0) {
            if (authCodes.includes(1)) {
                const b = Buffer.alloc(4)
                b.writeUInt32BE(1, 0)
                this.write(b)
            } else if (authCodes.includes(2)) {
                const b = Buffer.alloc(4)
                b.writeUInt32BE(2, 0)
                this.write(b)
                const challenge = await this.readExact(16)
                this.write(vncEncryptChallenge(challenge, password || ''))
            } else {
                throw new TightVNCUnsupportedError('VNC-сервер требует неподдерживаемый тип авторизации TightVNC')
            }
        }

        // 5. SecurityResult
        const secResult = await this.readUInt32()
        if (secResult !== 0) {
            let reason = 'Неверный VNC-пароль'
            try {
                if (this.buf.length >= 4) {
                    reason = await this.readUTF8()
                }
            } catch {
                // ignore
            }
            throw new Error(reason)
        }

        // 6. ClientInit (shared = 1)
        this.write(Buffer.from([1]))

        // 7. ServerInit
        await this.readExact(20) // width, height, pixelFormat
        const nameLen = await this.readUInt32()
        if (nameLen > 0) {
            await this.readExact(nameLen)
        }

        // 8. Tight ServerInit Interaction Capabilities
        const nSrv = await this.readUInt16()
        const nCli = await this.readUInt16()
        const nEnc = await this.readUInt16()
        await this.readUInt16() // padding

        if (nSrv > 0) await this.readExact(nSrv * 16)
        const clientCaps = new Set<number>()
        for (let i = 0; i < nCli; i++) {
            const cap = await this.readExact(16)
            clientCaps.add(cap.readUInt32BE(0))
        }
        if (nEnc > 0) await this.readExact(nEnc * 16)

        if (!clientCaps.has(FT_MSG.FILE_LIST_REQUEST)) {
            throw new TightVNCUnsupportedError('Передача файлов отключена в настройках VNC-сервера')
        }
    }

    close (): void {
        this.closed = true
        try {
            this.stream?.destroy()
        } catch {
            // ignore
        }
        this.stream = null
    }

    async list (dirPath: string): Promise<TightVNCFileEntry[]> {
        const cleanDir = this.normalizeVncPath(dirPath)
        const msg = Buffer.concat([
            this.u32(FT_MSG.FILE_LIST_REQUEST),
            Buffer.from([0]), // compressionLevel = 0
            this.encodeUTF8(cleanDir),
        ])
        this.write(msg)

        const replyId = await this.readNextFTMessage()
        if (replyId === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
            throw new Error(await this.readUTF8())
        }
        if (replyId !== FT_MSG.FILE_LIST_REPLY) {
            throw new Error(`Неожиданный ответ VNC (0x${replyId.toString(16)})`)
        }

        const coLevel = await this.readUInt8()
        const coSize = await this.readUInt32()
        const uncoSize = await this.readUInt32()
        const raw = coSize > 0 ? await this.readExact(coSize) : Buffer.alloc(0)
        const data = coLevel === 0 ? raw : zlib.inflateSync(raw)
        if (data.length < 4 && uncoSize > 0) {
            throw new Error('Повреждённый список файлов от VNC-сервера')
        }
        if (data.length === 0) return []

        let off = 0
        const count = data.readUInt32BE(off); off += 4
        const entries: TightVNCFileEntry[] = []
        const prefix = cleanDir === '/' ? '/' : `${cleanDir}/`

        for (let i = 0; i < count; i++) {
            const size = Number(data.readBigUInt64BE(off)); off += 8
            const modTimeMs = Number(data.readBigUInt64BE(off)); off += 8
            const flags = data.readUInt16BE(off); off += 2
            const nameLen = data.readUInt32BE(off); off += 4
            const nameBuf = data.subarray(off, off + nameLen); off += nameLen
            const name = this.decodeUTF8(nameBuf)
            const isDirectory = (flags & 0x01) !== 0
            entries.push({
                name,
                fullPath: `${prefix}${name}`,
                isDirectory,
                size: isDirectory ? 0 : size,
                modified: modTimeMs > 0 ? new Date(modTimeMs).toLocaleString('ru-RU') : '',
            })
        }

        return entries.sort((a, b) => {
            if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
            return a.name.localeCompare(b.name, 'ru')
        })
    }

    async upload (
        localPath: string,
        remoteDir: string,
        onProgress?: (p: TightVNCProgress) => void,
    ): Promise<void> {
        const fileName = path.basename(localPath)
        const cleanDir = this.normalizeVncPath(remoteDir)
        const remotePath = cleanDir === '/' ? `/${fileName}` : `${cleanDir}/${fileName}`
        const stat = fs.statSync(localPath)
        const total = stat.size

        this.write(Buffer.concat([
            this.u32(FT_MSG.UPLOAD_START_REQUEST),
            this.encodeUTF8(remotePath),
            Buffer.from([1]), // overwrite = true
            this.u64(0), // offset = 0
        ]))

        const startReply = await this.readNextFTMessage()
        if (startReply === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
            throw new Error(await this.readUTF8())
        }
        if (startReply !== FT_MSG.UPLOAD_START_REPLY) {
            throw new Error(`Неожиданный ответ на начало загрузки (0x${startReply.toString(16)})`)
        }

        onProgress?.({ fileName, transferred: 0, total, percent: 0 })

        const fd = fs.openSync(localPath, 'r')
        const chunkBuf = Buffer.allocUnsafe(CHUNK_SIZE)
        let sent = 0
        try {
            while (true) {
                const read = fs.readSync(fd, chunkBuf, 0, CHUNK_SIZE, sent)
                if (read <= 0) break
                const slice = chunkBuf.subarray(0, read)
                this.write(Buffer.concat([
                    this.u32(FT_MSG.UPLOAD_DATA_REQUEST),
                    Buffer.from([0]), // compressionLevel = 0
                    this.u32(read),
                    this.u32(read),
                    slice,
                ]))
                const dataReply = await this.readNextFTMessage()
                if (dataReply === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
                    throw new Error(await this.readUTF8())
                }
                if (dataReply !== FT_MSG.UPLOAD_DATA_REPLY) {
                    throw new Error(`Неожиданный ответ при передаче данных (0x${dataReply.toString(16)})`)
                }
                sent += read
                const percent = total > 0 ? Math.min(100, Math.round((sent / total) * 100)) : 100
                onProgress?.({ fileName, transferred: sent, total, percent })
            }
        } finally {
            fs.closeSync(fd)
        }

        this.write(Buffer.concat([
            this.u32(FT_MSG.UPLOAD_END_REQUEST),
            this.u16(0),
            this.u64(Math.floor(stat.mtimeMs || Date.now())),
        ]))
        const endReply = await this.readNextFTMessage()
        if (endReply === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
            throw new Error(await this.readUTF8())
        }
        if (endReply !== FT_MSG.UPLOAD_END_REPLY) {
            throw new Error(`Неожиданный ответ завершения загрузки (0x${endReply.toString(16)})`)
        }
        onProgress?.({ fileName, transferred: total, total, percent: 100 })
    }

    async download (
        remotePath: string,
        localDestDir: string,
        totalSizeHint = 0,
        onProgress?: (p: TightVNCProgress) => void,
    ): Promise<string> {
        const cleanRemote = this.normalizeVncPath(remotePath)
        const fileName = path.posix.basename(cleanRemote)
        const localFilePath = path.join(localDestDir, fileName)
        const partPath = `${localFilePath}.tabby.part`

        this.write(Buffer.concat([
            this.u32(FT_MSG.DOWNLOAD_START_REQUEST),
            this.encodeUTF8(cleanRemote),
            this.u64(0),
        ]))

        const startReply = await this.readNextFTMessage()
        if (startReply === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
            throw new Error(await this.readUTF8())
        }
        if (startReply !== FT_MSG.DOWNLOAD_START_REPLY) {
            throw new Error(`Неожиданный ответ на начало скачивания (0x${startReply.toString(16)})`)
        }

        const fd = fs.openSync(partPath, 'w')
        let received = 0
        let completed = false
        onProgress?.({ fileName, transferred: 0, total: totalSizeHint, percent: 0 })

        try {
            while (true) {
                this.write(Buffer.concat([
                    this.u32(FT_MSG.DOWNLOAD_DATA_REQUEST),
                    Buffer.from([0]), // compressionLevel = 0
                    this.u32(CHUNK_SIZE),
                ]))

                const msgId = await this.readNextFTMessage()
                if (msgId === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
                    throw new Error(await this.readUTF8())
                }
                if (msgId === FT_MSG.DOWNLOAD_END_REPLY) {
                    await this.readUInt8() // flags
                    await this.readExact(8) // modTime
                    break
                }
                if (msgId !== FT_MSG.DOWNLOAD_DATA_REPLY) {
                    throw new Error(`Неожиданный ответ при скачивании (0x${msgId.toString(16)})`)
                }

                const coLevel = await this.readUInt8()
                const coSize = await this.readUInt32()
                await this.readUInt32() // uncoSize
                const raw = coSize > 0 ? await this.readExact(coSize) : Buffer.alloc(0)
                const data = coLevel === 0 ? raw : zlib.inflateSync(raw)
                if (data.length > 0) {
                    fs.writeSync(fd, data)
                    received += data.length
                    const total = Math.max(totalSizeHint, received)
                    const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 100
                    onProgress?.({ fileName, transferred: received, total, percent })
                }
            }
            fs.closeSync(fd)
            fs.renameSync(partPath, localFilePath)
            completed = true
            onProgress?.({ fileName, transferred: received, total: received, percent: 100 })
            return localFilePath
        } finally {
            if (!completed) {
                try { fs.closeSync(fd) } catch { /* ignore */ }
                try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath) } catch { /* ignore */ }
            }
        }
    }

    async mkdir (remoteDir: string, folderName: string): Promise<void> {
        const cleanDir = this.normalizeVncPath(remoteDir)
        const target = cleanDir === '/' ? `/${folderName}` : `${cleanDir}/${folderName}`
        this.write(Buffer.concat([
            this.u32(FT_MSG.MKDIR_REQUEST),
            this.encodeUTF8(target),
        ]))
        const replyId = await this.readNextFTMessage()
        if (replyId === FT_MSG.LAST_REQUEST_FAILED_REPLY) {
            throw new Error(await this.readUTF8())
        }
        if (replyId !== FT_MSG.MKDIR_REPLY) {
            throw new Error(`Неожиданный ответ создания папки (0x${replyId.toString(16)})`)
        }
    }

    private normalizeVncPath (p: string): string {
        let s = (p || '/').trim().replace(/\\/g, '/')
        if (!s.startsWith('/')) s = `/${s}`
        if (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1)
        return s
    }

    private encodeUTF8 (str: string): Buffer {
        const text = Buffer.from(str, 'utf8')
        const out = Buffer.alloc(4 + text.length + 1)
        out.writeUInt32BE(text.length + 1, 0)
        text.copy(out, 4)
        out[4 + text.length] = 0
        return out
    }

    private decodeUTF8 (buf: Buffer): string {
        let end = buf.length
        while (end > 0 && buf[end - 1] === 0) end--
        return buf.subarray(0, end).toString('utf8')
    }

    private u16 (v: number): Buffer {
        const b = Buffer.alloc(2)
        b.writeUInt16BE(v, 0)
        return b
    }

    private u32 (v: number): Buffer {
        const b = Buffer.alloc(4)
        b.writeUInt32BE(v >>> 0, 0)
        return b
    }

    private u64 (v: number): Buffer {
        const b = Buffer.alloc(8)
        b.writeBigUInt64BE(BigInt(v), 0)
        return b
    }

    private write (data: Buffer): void {
        if (!this.stream || this.closed) {
            throw new Error('VNC-соединение закрыто')
        }
        this.stream.write(data)
    }

    private async readNextFTMessage (): Promise<number> {
        while (true) {
            const first = await this.readUInt8()
            if (first === 0xFC) {
                const rest = await this.readExact(3)
                return ((0xFC << 24) | (rest[0] << 16) | (rest[1] << 8) | rest[2]) >>> 0
            }
            if (first === 2) {
                continue // Bell
            }
            if (first === 3) {
                await this.readExact(3)
                const len = await this.readUInt32()
                if (len > 0) await this.readExact(len)
                continue
            }
            throw new Error(`Неизвестное сообщение RFB (0x${first.toString(16)})`)
        }
    }

    private async readUInt8 (): Promise<number> {
        return (await this.readExact(1))[0]
    }

    private async readUInt16 (): Promise<number> {
        return (await this.readExact(2)).readUInt16BE(0)
    }

    private async readUInt32 (): Promise<number> {
        return (await this.readExact(4)).readUInt32BE(0)
    }

    private async readUTF8 (): Promise<string> {
        const len = await this.readUInt32()
        if (len === 0) return ''
        return this.decodeUTF8(await this.readExact(len))
    }

    private readExact (n: number): Promise<Buffer> {
        if (n === 0) return Promise.resolve(Buffer.alloc(0))
        if (this.buf.length >= n) {
            const out = this.buf.subarray(0, n)
            this.buf = this.buf.subarray(n)
            return Promise.resolve(out)
        }
        if (this.closed || this.closeError) {
            return Promise.reject(this.closeError || new Error('VNC-соединение закрыто'))
        }
        return new Promise((resolve, reject) => {
            this.waiters.push({
                need: n,
                resolve: () => {
                    const out = this.buf.subarray(0, n)
                    this.buf = this.buf.subarray(n)
                    resolve(out)
                },
                reject,
            })
        })
    }

    private flushWaiters (): void {
        while (this.waiters.length > 0 && this.buf.length >= this.waiters[0].need) {
            const w = this.waiters.shift()!
            w.resolve()
        }
    }

    private failAll (err: Error): void {
        this.closed = true
        this.closeError = err
        while (this.waiters.length > 0) {
            this.waiters.shift()!.reject(err)
        }
    }
}