import * as crypto from 'crypto'
import * as net from 'net'
import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, LogService, Logger, SplitTabComponent } from 'tabby-core'
import { SSHTabComponent } from 'tabby-ssh'
import { WebSocketServer, WebSocket } from 'ws'

export interface VNCBridgeHandle {
    wsUrl: string
    close: () => void
}

@Injectable({ providedIn: 'root' })
export class VNCBridgeService {
    private logger: Logger

    constructor (
        private app: AppService,
        logService: LogService,
    ) {
        this.logger = logService.create('vnc-bridge')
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

    async createBridge (
        host: string,
        port: number,
        sshTunnelProfileId?: string | null,
    ): Promise<VNCBridgeHandle> {
        const token = crypto.randomBytes(16).toString('hex')
        const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 })

        await new Promise<void>((resolve, reject) => {
            wss.once('listening', () => resolve())
            wss.once('error', err => reject(err))
        })

        const addr = wss.address()
        const wsPort = typeof addr === 'object' && addr ? addr.port : 0
        if (!wsPort) {
            wss.close()
            throw new Error('Failed to bind local WebSocket bridge')
        }

        wss.on('connection', async (ws: WebSocket, req) => {
            const reqUrl = req.url || ''
            if (!reqUrl.includes(`token=${token}`)) {
                ws.close(1008, 'Unauthorized')
                return
            }

            if (sshTunnelProfileId) {
                await this.pipeViaSSHTunnel(ws, host, port, sshTunnelProfileId)
            } else {
                this.pipeDirectTCP(ws, host, port)
            }
        })

        return {
            wsUrl: `ws://127.0.0.1:${wsPort}/?token=${token}`,
            close: () => {
                try {
                    for (const client of wss.clients) {
                        client.terminate()
                    }
                    wss.close()
                } catch (err) {
                    this.logger.warn('Error closing VNC bridge:', err)
                }
            },
        }
    }

    private pipeDirectTCP (ws: WebSocket, host: string, port: number): void {
        const socket = net.createConnection({ host, port })

        socket.on('data', (chunk: Buffer) => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(chunk)
            }
        })

        socket.on('error', err => {
            this.logger.warn(`VNC TCP error (${host}:${port}):`, err)
            if (ws.readyState === WebSocket.OPEN) {
                ws.close(1011, err.message)
            }
        })

        socket.on('close', () => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.close()
            }
        })

        ws.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
            if (!socket.destroyed) {
                const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer)
                socket.write(buf)
            }
        })

        ws.on('close', () => {
            if (!socket.destroyed) {
                socket.destroy()
            }
        })
    }

    private async pipeViaSSHTunnel (
        ws: WebSocket,
        host: string,
        port: number,
        sshProfileId: string,
    ): Promise<void> {
        const sshTab = this.findOpenSSHTab(sshProfileId)
        if (!sshTab?.sshSession?.ssh) {
            ws.close(1011, 'Сначала откройте выбранную SSH-вкладку для туннеля')
            return
        }

        try {
            const client = sshTab.sshSession.ssh
            const rawChannel = await client.openTCPForwardChannel({
                addressToConnectTo: host,
                portToConnectTo: port,
                originatorAddress: '127.0.0.1',
                originatorPort: 0,
            })
            const channel = await client.activateChannel(rawChannel)

            const subs: Array<{ unsubscribe: () => void }> = []
            const cleanup = () => {
                for (const s of subs) {
                    try { s.unsubscribe() } catch { /* ignore */ }
                }
                try { channel.close() } catch { /* ignore */ }
            }

            if (channel.data$) {
                subs.push(channel.data$.subscribe({
                    next: (data: Uint8Array) => {
                        if (ws.readyState === WebSocket.OPEN) {
                            ws.send(Buffer.from(data))
                        }
                    },
                    error: () => {
                        if (ws.readyState === WebSocket.OPEN) ws.close()
                        cleanup()
                    },
                    complete: () => {
                        if (ws.readyState === WebSocket.OPEN) ws.close()
                        cleanup()
                    },
                }))
            }

            if (channel.closed$) {
                subs.push(channel.closed$.subscribe(() => {
                    if (ws.readyState === WebSocket.OPEN) ws.close()
                    cleanup()
                }))
            }

            ws.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
                const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer)
                channel.write(new Uint8Array(buf))
            })

            ws.on('close', () => cleanup())
        } catch (err: any) {
            this.logger.error('SSH tunnel error for VNC:', err)
            if (ws.readyState === WebSocket.OPEN) {
                ws.close(1011, err?.message || 'SSH tunnel failed')
            }
        }
    }
}
