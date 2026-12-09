declare module '*.html' {
    const content: string
    export default content
}

declare module '*.css' {
    const content: string
    export default content
}

declare module 'tabby-core' {
    import { NgModule, Type } from '@angular/core'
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

    export abstract class ConfigProvider {
        defaults: any
        platformDefaults?: any
    }

    export class ConfigService {
        store: any
        changed$: Observable<void>
        ready$: Observable<boolean>
        save (): Promise<void>
    }

    export const VAULT_SECRET_TYPE_FILE: string

    export interface VaultSecretKey {
        [key: string]: any
    }

    export interface VaultSecret {
        type: string
        key: VaultSecretKey
        value: string
    }

    export interface VaultFileSecret extends VaultSecret {
        key: {
            id: string
            description: string
        }
    }

    export class VaultService {
        ready$: Observable<boolean>
        contentChanged$: Observable<void>
        isEnabled (): boolean
        isOpen (): boolean
        getSecret (type: string, key: VaultSecretKey): Promise<VaultSecret | null>
        addSecret (secret: VaultSecret): Promise<void>
        updateSecret (secret: VaultSecret, update: VaultSecret): Promise<void>
        removeSecret (type: string, key: VaultSecretKey): Promise<void>
    }

    export interface PartialProfile<T = any> {
        id?: string
        type: string
        name?: string
        group?: string
        options?: Partial<T['options']>
        [key: string]: any
    }

    export class ProfilesService {
        getProfiles (options?: { includeBuiltin?: boolean; clone?: boolean }): Promise<PartialProfile<any>[]>
        writeProfile (profile: PartialProfile<any>): Promise<void>
        openNewTabForProfile<P = any> (profile: PartialProfile<P>): Promise<BaseTabComponent | null>
    }

    export interface SelectorOption<T> {
        name: string
        description?: string
        icon?: string
        result?: T
    }

    export class SelectorService {
        show<T> (name: string, options: SelectorOption<T>[]): Promise<T>
    }

    export abstract class FileProvider {
        name: string
        abstract isAvailable (): Promise<boolean>
        abstract selectAndStoreFile (description: string): Promise<string>
        abstract retrieveFile (key: string): Promise<Buffer>
    }

    export class FileProvidersService {
        selectAndStoreFile (description: string): Promise<string>
        selectProvider (): Promise<FileProvider>
    }

    export class LocaleService {
        refresh (): void
        setLocale (lang: string): Promise<void>
        getLocale (): string
    }

    export class BaseTabComponent {
        title: string
    }

    export class SplitTabComponent extends BaseTabComponent {
        tabAdded$: Observable<BaseTabComponent>
        getAllTabs (): BaseTabComponent[]
    }

    export class AppService {
        tabs: BaseTabComponent[]
        tabOpened$: Observable<BaseTabComponent>
        tabsChanged$: Observable<void>
        ready$: Observable<void>
    }

    export interface MenuItemOptions {
        label?: string
        sublabel?: string
        enabled?: boolean
        type?: 'normal' | 'separator' | 'submenu' | 'checkbox' | 'radio'
        click?: () => void
        submenu?: MenuItemOptions[]
    }

    export abstract class TabContextMenuItemProvider {
        weight?: number
        abstract getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]>
    }

    export default class TabbyCoreModule {}
}

declare module 'tabby-settings' {
    import { Type } from '@angular/core'

    export abstract class SettingsTabProvider {
        id: string
        icon: string
        title: string
        abstract getComponentType (): Type<any>
    }
}

declare module 'tabby-terminal' {
    export interface ConnectableTerminalProfile {
        id?: string
        type: string
        name: string
        options: any
    }
}

declare module 'tabby-ssh' {
    import { Observable } from 'rxjs'
    import { BaseTabComponent } from 'tabby-core'
    import { ConnectableTerminalProfile } from 'tabby-terminal'

    export interface SSHProfileOptions {
        host: string
        port?: number
        user: string
        auth: null | 'password' | 'publicKey' | 'agent' | 'keyboardInteractive'
        password?: string
        privateKeys: string[]
        [key: string]: any
    }

    export interface SSHProfile extends ConnectableTerminalProfile {
        options: SSHProfileOptions
    }

    export class SSHSession {
        open: boolean
        ssh: any
        activePrivateKey: any
        authUsername: string | null
        profile: SSHProfile
    }

    export class SSHTabComponent extends BaseTabComponent {
        profile: SSHProfile
        sshSession: SSHSession | null
        session: any
        sessionChanged$: Observable<any>
    }
}
