import { Profile } from 'tabby-core'

export interface VNCProfileOptions {
    host: string
    port: number
    viewOnly: boolean
    scaleViewport: boolean
    resizeSession: boolean
    resolution?: string
    qualityLevel: number
    compressionLevel: number
    sshTunnelProfileId: string | null
    winAdminUser: string
}

export interface VNCProfile extends Profile {
    type: 'vnc'
    options: VNCProfileOptions
}
