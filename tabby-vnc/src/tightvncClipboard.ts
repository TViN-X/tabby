import { Duplex } from 'stream'
import { vncEncryptChallenge } from './vncDes'

const CLIENT_CUT_TEXT_UTF8 = 0xFC000200
const ENABLE_CUT_TEXT_UTF8 = 0xFC000201
const SERVER_CUT_TEXT_UTF8 = 0xFC000200

export class TightVNCClipboardChannel {
    isUtf8Supported = false
    onRemoteClipboard: ((text: string) => void) | null = null

    private stream: Duplex | null = null
    private buf: Buffer = Buffer.alloc(0)
    private waiters: Array<{ need: number; resolve: () => void; reject: (err: Error) => void }> = []
    private closed = false
    private closeError: Error | null = null

    async connect (stream: Duplex, password: string): Promise<boolean> {
        this.stream = stream
        this.buf = Buffer.alloc(0)
        this.closed = false
        this.closeError = null

        stream.on('data', (chunk: Buffer) => {
            this.buf = Buffer.concat([this.buf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)])
            this.flushWaiters()
        })
        stream.on('error', (err: Error) => this.failAll(err))
        stream.on('close', () => this.failAll(new Error('Clipboard channel closed')))

        await this.readExact(12)
        this.write(Buffer.from('RFB 003.008\n', 'ascii'))

        const secCount = await this.readUInt8()
        if (secCount === 0) return false
        const secTypes = await this.readExact(secCount)
        if (!secTypes.includes(16)) {
            return false
        }
        this.write(Buffer.from([16]))

        const numTunnels = await this.readUInt32()
        if (numTunnels > 0) {
            await this.readExact(numTunnels * 16)
            this.write(this.u32(0))
        }

        const numAuth = await this.readUInt32()
        const authCodes: number[] = []
        for (let i = 0; i < numAuth; i++) {
            const cap = await this.readExact(16)
            authCodes.push(cap.readUInt32BE(0))
        }
        if (numAuth > 0) {
            if (authCodes.includes(1)) {
                this.write(this.u32(1))
            } else if (authCodes.includes(2)) {
                this.write(this.u32(2))
                const challenge = await this.readExact(16)
                this.write(vncEncryptChallenge(challenge, password || ''))
            } else {
                return false
            }
        }

        const secResult = await this.readUInt32()
        if (secResult !== 0) return false

        this.write(Buffer.from([1])) // shared = 1

        await this.readExact(20)
        const nameLen = await this.readUInt32()
        if (nameLen > 0) await this.readExact(nameLen)

        const nSrv = await this.readUInt16()
        const nCli = await this.readUInt16()
        const nEnc = await this.readUInt16()
        await this.readUInt16()

        if (nSrv > 0) await this.readExact(nSrv * 16)
        const clientCaps = new Set<number>()
        for (let i = 0; i < nCli; i++) {
            const cap = await this.readExact(16)
            clientCaps.add(cap.readUInt32BE(0))
        }
        if (nEnc > 0) await this.readExact(nEnc * 16)

        if (!clientCaps.has(CLIENT_CUT_TEXT_UTF8) && !clientCaps.has(ENABLE_CUT_TEXT_UTF8)) {
            return false
        }

        this.isUtf8Supported = true
        if (clientCaps.has(ENABLE_CUT_TEXT_UTF8)) {
            this.write(this.u32(ENABLE_CUT_TEXT_UTF8))
        }

        this.receiveLoop().catch(() => null)
        return true
    }

    sendClipboard (text: string): void {
        if (!this.stream || this.closed || !this.isUtf8Supported) return
        const bytes = Buffer.from(text, 'utf8')
        this.write(Buffer.concat([
            this.u32(CLIENT_CUT_TEXT_UTF8),
            this.u32(bytes.length),
            bytes,
        ]))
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

    private async receiveLoop (): Promise<void> {
        while (!this.closed) {
            const first = await this.readUInt8()
            if (first === 0xFC) {
                const rest = await this.readExact(3)
                const msgId = ((0xFC << 24) | (rest[0] << 16) | (rest[1] << 8) | rest[2]) >>> 0
                if (msgId === SERVER_CUT_TEXT_UTF8) {
                    const len = await this.readUInt32()
                    const data = len > 0 ? await this.readExact(len) : Buffer.alloc(0)
                    const text = data.toString('utf8').replace(/\0+$/, '')
                    this.onRemoteClipboard?.(text)
                }
            } else if (first === 3) {
                await this.readExact(3)
                const len = await this.readUInt32()
                const data = len > 0 ? await this.readExact(len) : Buffer.alloc(0)
                this.onRemoteClipboard?.(data.toString('latin1'))
            } else if (first === 2) {
                continue
            }
        }
    }

    private u32 (v: number): Buffer {
        const b = Buffer.alloc(4)
        b.writeUInt32BE(v >>> 0, 0)
        return b
    }

    private write (data: Buffer): void {
        if (!this.stream || this.closed) return
        this.stream.write(data)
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

    private readExact (n: number): Promise<Buffer> {
        if (n === 0) return Promise.resolve(Buffer.alloc(0))
        if (this.buf.length >= n) {
            const out = this.buf.subarray(0, n)
            this.buf = this.buf.subarray(n)
            return Promise.resolve(out)
        }
        if (this.closed || this.closeError) {
            return Promise.reject(this.closeError || new Error('Closed'))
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
            this.waiters.shift()!.resolve()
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