import { ChangeDetectorRef, OnInit } from '@angular/core';
import { AppService, ConfigService, HostAppService, NotificationsService, PlatformService, TranslateService } from 'tabby-core';
import { BackupService, BackupSnapshotItem, RemoteBackupDeviceItem } from '../services/backup.service';
import { SyncService, ConnectionTestResult } from '../services/sync.service';
import { DeviceIdentityService } from '../services/device-identity.service';
import { SyncEngineService } from '../services/sync-engine.service';
import { SyncMergerService } from '../services/sync-merger.service';
import { SyncClusterMember } from '../models/sync.model';
type SettingsSubTab = 'sync' | 'backups' | 'security' | 'about';
type BackupView = 'local' | 'remote';
interface ChangelogEntry {
    version: string;
    date: string;
    htmlBody: string;
}
interface UpdateInfo {
    version: string;
    url: string;
    publishedAt: string;
    body: string;
}
/**
 * Modular Settings Tab Component for Tabby Sync & Backup
 * Features:
 * - 5 sub-navigation tabs (Sync, Backups, Security, Changelog, About)
 * - Dual backup engine: Local (in Tabby directory) and Remote (/backups on sync target)
 * - Real-time encryption verification in backup tables with zero performance impact
 * - Safe password change workflow with confirmation and batch re-encryption of local backups
 * - Prompt for historic passwords when restoring backups created under earlier keys
 */
export declare class SyncAndBackupSettingsTabComponent implements OnInit {
    config: ConfigService;
    private notifications;
    private platform;
    private hostApp;
    private backupService;
    private syncService;
    deviceIdentity: DeviceIdentityService;
    syncEngine: SyncEngineService;
    private syncMerger;
    translate: TranslateService;
    private app;
    private cdr;
    true: boolean;
    activeTab: SettingsSubTab;
    backupView: BackupView;
    pluginVersion: string;
    changelogEntries: ChangelogEntry[];
    isLoadingChangelog: boolean;
    changelogSource: 'github' | 'local';
    isDirty: boolean;
    formData: any;
    localBackups: BackupSnapshotItem[];
    remoteBackups: BackupSnapshotItem[];
    remoteBackupDevices: RemoteBackupDeviceItem[];
    selectedRemoteBackupDeviceId: string;
    isLoadingBackups: boolean;
    remoteTargetDescription: string;
    isTestingConnection: boolean;
    connectionTestResult: ConnectionTestResult | null;
    connectionStatus: 'untested' | 'testing' | 'connected' | 'error';
    showWebdavPassword: boolean;
    isChangingPassword: boolean;
    oldPasswordInput: string;
    newPasswordInput: string;
    confirmPasswordInput: string;
    showOldPassword: boolean;
    showNewPassword: boolean;
    showConfirmPassword: boolean;
    reEncryptLocalBackups: boolean;
    promptRestoreSnapshot: BackupSnapshotItem | null;
    promptPasswordInput: string;
    showPromptPassword: boolean;
    thisDeviceId: string;
    thisDeviceName: string;
    thisPlatform: string;
    clusterMembers: SyncClusterMember[];
    isLoadingCluster: boolean;
    syncUnlockPasswordInput: string;
    showSyncUnlockPassword: boolean;
    isCheckingUpdates: boolean;
    hasCheckedUpdates: boolean;
    updateInfo: UpdateInfo | null;
    discoveredPluginKeys: string[];
    get hasSavedPassword(): boolean;
    get passwordsMatch(): boolean;
    constructor(config: ConfigService, notifications: NotificationsService, platform: PlatformService, hostApp: HostAppService, backupService: BackupService, syncService: SyncService, deviceIdentity: DeviceIdentityService, syncEngine: SyncEngineService, syncMerger: SyncMergerService, translate: TranslateService, app: AppService, cdr: ChangeDetectorRef);
    t(key: string, params?: Record<string, any>): string;
    ngOnInit(): Promise<void>;
    resetForm(): void;
    refreshDiscoveredPluginKeys(): void;
    isPluginKeyExcluded(key: string): boolean;
    onTogglePluginKey(key: string, include: boolean): void;
    selectAllPluginKeys(): void;
    deselectAllPluginKeys(): void;
    onProviderChange(provider: string): void;
    onStorageParamChange(field: string, value: any): void;
    testStorageConnection(): Promise<void>;
    isSyncConfigured(): boolean;
    onToggleSyncVault(event: any): Promise<void>;
    onFieldChange(field: string, value: any): void;
    onDeviceNameChange(name: string): void;
    copyDeviceId(): void;
    applySyncUnlockPassword(): Promise<void>;
    triggerSyncNow(): Promise<void>;
    loadClusterDevices(): Promise<void>;
    formatClusterDate(isoString: string): string;
    getPlatformLabel(plat: string): string;
    saveSettings(): Promise<void>;
    discardChanges(): void;
    setTab(tab: SettingsSubTab): Promise<void>;
    setBackupView(view: BackupView): void;
    onNewPasswordInput(val: string): void;
    onConfirmPasswordInput(val: string): void;
    canApplyPassword(): boolean;
    hasNoProfiles(): boolean;
    applyPasswordUpdate(): Promise<void>;
    getEncryptionLabel(item: BackupSnapshotItem): string;
    getEncryptionTooltip(item: BackupSnapshotItem): string;
    loadLocalBackups(): Promise<void>;
    loadRemoteBackups(): Promise<void>;
    onRemoteDeviceChanged(deviceId: string): Promise<void>;
    createLocalBackupNow(): Promise<void>;
    createRemoteBackupNow(): Promise<void>;
    private confirmRestoreAction;
    restoreLocalBackup(item: BackupSnapshotItem): Promise<void>;
    restoreRemoteBackup(item: BackupSnapshotItem): Promise<void>;
    confirmRestoreWithPassword(): Promise<void>;
    cancelPromptRestore(): void;
    uploadLocalToRemote(item: BackupSnapshotItem): Promise<void>;
    deleteLocalBackup(item: BackupSnapshotItem): Promise<void>;
    deleteRemoteBackup(item: BackupSnapshotItem): Promise<void>;
    openSnapshotsFolder(): void;
    openUrl(url: string): void;
    browseLocalSyncFolder(): Promise<void>;
    checkForUpdates(): Promise<void>;
    openPluginsTab(): void;
    copyDiagnostics(): Promise<void>;
    getProviderTitle(): string;
    triggerUpload(): void;
    triggerDownload(): void;
    private isNewerVersion;
    formatMarkdown(text: string): string;
    loadLocalChangelog(): void;
    refreshChangelog(): Promise<void>;
}
export {};
