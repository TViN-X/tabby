import { Injectable } from '@angular/core'
import { NewTabParameters, PartialProfile, QuickConnectProfileProvider } from 'tabby-core'
import { VNCProfile } from './api'
import { VNCTabComponent } from './components/vncTab.component'
import { VNCProfileSettingsComponent } from './components/vncProfileSettings.component'

@Injectable({ providedIn: 'root' })
export class VNCProfilesService extends QuickConnectProfileProvider<VNCProfile> {
    id = 'vnc'
    name = 'VNC'
    settingsComponent = VNCProfileSettingsComponent
    configDefaults = {
        icon: 'fas fa-desktop',
        options: {
            host: '',
            port: 5900,
            viewOnly: false,
            scaleViewport: true,
            resizeSession: false,
            resolution: 'auto',
            qualityLevel: 6,
            compressionLevel: 2,
            sshTunnelProfileId: null,
            winAdminUser: '',
        },
    }

    async getBuiltinProfiles (): Promise<PartialProfile<VNCProfile>[]> {
        return [
            {
                id: 'vnc:template',
                type: 'vnc',
                name: 'VNC-подключение',
                icon: 'fas fa-desktop',
                options: { ...this.configDefaults.options },
                isBuiltin: true,
                isTemplate: true,
                weight: -1,
            },
        ]
    }

    async getNewTabParameters (profile: VNCProfile): Promise<NewTabParameters<VNCTabComponent>> {
        return {
            type: VNCTabComponent,
            inputs: { profile },
        }
    }

    getSuggestedName (profile: PartialProfile<VNCProfile>): string | null {
        if (!profile.options?.host) {
            return null
        }
        return `VNC ${profile.options.host}`
    }

    getDescription (profile: PartialProfile<VNCProfile>): string | null {
        if (!profile.options?.host) {
            return null
        }
        return `${profile.options.host}:${profile.options.port || 5900}`
    }

    quickConnect (query: string): PartialProfile<VNCProfile> | null {
        let raw = query.trim()
        if (!raw) return null
        if (raw.startsWith('vnc://')) {
            raw = raw.slice('vnc://'.length)
        }
        const [host, portStr] = raw.split(':')
        if (!host) return null
        const port = portStr ? parseInt(portStr, 10) : 5900
        return {
            name: `VNC ${host}`,
            type: 'vnc',
            options: {
                ...this.configDefaults.options,
                host,
                port: Number.isFinite(port) && port > 0 ? port : 5900,
            },
        }
    }

    intoQuickConnectString (profile: VNCProfile): string | null {
        if (!profile.options?.host) return null
        return `${profile.options.host}:${profile.options.port || 5900}`
    }
}
