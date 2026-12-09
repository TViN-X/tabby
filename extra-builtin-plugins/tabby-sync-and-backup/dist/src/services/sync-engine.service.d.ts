import { ConfigService, NotificationsService, PlatformService, TranslateService } from 'tabby-core';
import { SyncService } from './sync.service';
import { DeviceIdentityService } from './device-identity.service';
import { SyncMergerService } from './sync-merger.service';
import { BackupService } from './backup.service';
import { SyncMergeResult } from '../models/sync.model';
export type SyncEngineStatus = 'idle' | 'syncing' | 'success' | 'error' | 'password_required' | 'password_mismatch';
export declare class SyncEngineService {
    private config;
    private notifications;
    private syncService;
    private deviceIdentity;
    private syncMerger;
    private backupService;
    private translate;
    private platform;
    isSyncing: boolean;
    lastSyncStatus: SyncEngineStatus;
    lastSyncError?: string;
    lastSyncResult?: SyncMergeResult;
    lastSyncTime?: Date;
    passwordErrorDevice?: string;
    passwordErrorEpoch?: number;
    private lastFocusSyncTimestamp;
    private periodicIntervalId;
    private isInitialized;
    private configChangeTimer;
    private lastSyncedConfigHash;
    constructor(config: ConfigService, notifications: NotificationsService, syncService: SyncService, deviceIdentity: DeviceIdentityService, syncMerger: SyncMergerService, backupService: BackupService, translate: TranslateService, platform: PlatformService);
    /**
     * Initialize automatic sync triggers (Startup, Window Focus, Periodic interval)
     */
    init(): void;
    /**
     * Restart or update periodic timer based on config
     */
    restartPeriodicTimer(): void;
    /**
     * Execute full multi-device synchronization cycle
     */
    syncNow(manual?: boolean): Promise<SyncMergeResult>;
}
