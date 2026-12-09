import { ToolbarButtonProvider, ToolbarButton, NotificationsService, HotkeyProvider, HotkeyDescription, ConfigProvider, ConfigService, AppService, TranslateService } from 'tabby-core';
import { BackupService } from './services/backup.service';
import { SyncEngineService } from './services/sync-engine.service';
/**
 * 1. Toolbar Button Provider for Tabby Sync & Backup
 */
export declare class SyncAndBackupToolbarButtonProvider extends ToolbarButtonProvider {
    private notifications;
    private app;
    private syncEngine;
    private translate;
    constructor(notifications: NotificationsService, app: AppService, syncEngine: SyncEngineService, translate: TranslateService);
    provide(): ToolbarButton[];
}
/**
 * 2. Hotkey Provider for Sync & Backup actions
 */
export declare class SyncAndBackupHotkeyProvider extends HotkeyProvider {
    private notifications;
    private syncEngine;
    private backupService;
    private translate;
    constructor(notifications: NotificationsService, syncEngine: SyncEngineService, backupService: BackupService, translate: TranslateService);
    provide(): Promise<HotkeyDescription[]>;
    handle(id: string): boolean;
}
/**
 * 3. Configuration Provider for Sync & Backup defaults
 */
export declare class SyncAndBackupConfigProvider extends ConfigProvider {
    defaults: {
        syncAndBackup: {
            syncEnabled: boolean;
            syncProvider: string;
            webdavUrl: string;
            webdavUsername: string;
            webdavPassword: string;
            webdavPath: string;
            localSyncPath: string;
            lastSyncedAt: any;
            deviceId: string;
            deviceName: string;
            syncProfiles: boolean;
            syncVault: boolean;
            syncColorSchemes: boolean;
            syncOnStartup: boolean;
            syncOnFocus: boolean;
            syncOnConfigChange: boolean;
            periodicSync: boolean;
            syncIntervalMinutes: number;
            backupEnabled: boolean;
            backupOnStartup: boolean;
            maxBackupsToKeep: number;
            lastBackupAt: any;
            encryptionEnabled: boolean;
            encryptionPassword: string;
            keyEpoch: number;
            keyUpdatedAt: any;
        };
    };
}
/**
 * 4. Main NgModule for Tabby Sync & Backup
 */
export default class SyncAndBackupModule {
    private syncEngine;
    private translate;
    private config;
    constructor(syncEngine: SyncEngineService, translate: TranslateService, config: ConfigService);
}
export { DeviceIdentityService } from './services/device-identity.service';
export { SyncMergerService } from './services/sync-merger.service';
export { SyncEngineService } from './services/sync-engine.service';
export { SyncService } from './services/sync.service';
export * from './models/sync.model';
