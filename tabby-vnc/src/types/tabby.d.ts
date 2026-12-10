declare module '*.html' {
    const content: string
    export default content
}

declare module '*.css' {
    const content: string
    export default content
}

declare module '@novnc/novnc' {
    export default class RFB {
        viewOnly: boolean
        scaleViewport: boolean
        resizeSession: boolean
        qualityLevel: number
        compressionLevel: number
        constructor (target: HTMLElement, url: string, options?: { credentials?: { password?: string; username?: string; target?: string } })
        addEventListener (type: string, listener: (e: any) => void): void
        removeEventListener (type: string, listener: (e: any) => void): void
        sendCredentials (credentials: { password?: string }): void
        sendCtrlAltDel (): void
        clipboardPasteFrom (text: string): void
        disconnect (): void
    }
}

declare module 'tabby-core' {
    import { Type } from '@angular/core'
    import { Observable } from 'rxjs'

    export interface Logger {
        debug (...args: any[]): void
        info (...args: any[]): void
        warn (...args: any[]): void
        error (...args: any[]): void
    }

    export class LogService {
        create (name: string): Logger
    }

    export class NotificationsService {
        info (text: string, details?: string): void
        notice (text: string, details?: string): void
        error (text: string, details?: string): void
    }

    export class VaultService {
        isEnabled (): boolean
        isOpen (): boolean
        getSecret (type: string, key: Record<string, any>): Promise<{ type: string; key: any; value: string } | null>
        addSecret (secret: { type: string; key: Record<string, any>; value: string }): Promise<void>
        removeSecret (type: string, key: Record<string, any>): Promise<void>
    }

    export interface Profile {
        id?: string
        type: string
        name: string
        icon?: string
        color?: string
        group?: string
        options?: any
        isBuiltin?: boolean
        isTemplate?: boolean
        weight?: number
    }

    export type PartialProfile<T extends Profile = Profile> = Partial<T> & { type: string }

    export interface ProfileSettingsComponent<P extends Profile = Profile, PP = any> {
        profile: P
    }

    export abstract class ProfileProvider<P extends Profile = Profile> {
        id: string
        name: string
        settingsComponent?: Type<ProfileSettingsComponent<P, any>>
        configDefaults?: any
        abstract getBuiltinProfiles (): Promise<PartialProfile<P>[]>
        abstract getNewTabParameters (profile: P): Promise<NewTabParameters<BaseTabComponent>>
        abstract getSuggestedName (profile: PartialProfile<P>): string | null
        abstract getDescription (profile: PartialProfile<P>): string | null
    }

    export abstract class QuickConnectProfileProvider<P extends Profile = Profile> extends ProfileProvider<P> {
        abstract quickConnect (query: string): PartialProfile<P> | null
        abstract intoQuickConnectString (profile: P): string | null
    }

    export class ProfilesService {
        getProfiles (options?: { includeBuiltin?: boolean; clone?: boolean }): Promise<PartialProfile<any>[]>
    }

    export interface NewTabParameters<T extends BaseTabComponent = BaseTabComponent> {
        type: Type<T>
        inputs?: Record<string, any>
    }

    export class BaseTabComponent {
        constructor (injector: any)
        title: string
        setTitle (title: string): void
        destroy (): void
        ngOnDestroy (): void
    }

    export class SplitTabComponent extends BaseTabComponent {
        getAllTabs (): BaseTabComponent[]
    }

    export class AppService {
        tabs: BaseTabComponent[]
        openNewTab<T extends BaseTabComponent> (params: NewTabParameters<T>): T
    }

    export class PromptModalComponent {
        prompt: string
        password: boolean
        value: string
        showRememberCheckbox: boolean
    }

    export default class TabbyCoreModule {}
}

declare module 'tabby-ssh' {
    import { Observable } from 'rxjs'
    import { BaseTabComponent } from 'tabby-core'

    export class SSHSession {
        open: boolean
        ssh: any
        profile: any
    }

    export class SSHTabComponent extends BaseTabComponent {
        profile: any
        sshSession: SSHSession | null
    }
}
