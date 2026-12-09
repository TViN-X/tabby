import { ConfigService, NotificationsService } from 'tabby-core';
import { EncryptionStatus } from './crypto.service';
import { DeviceIdentityService } from './device-identity.service';
export type BackupTrigger = 'Manual' | 'Pre-Sync' | 'Startup' | 'Pre-Restore';
export interface BackupSnapshotItem {
    id: string;
    filename: string;
    timestamp: number;
    formattedDate: string;
    sizeKb: number;
    trigger: BackupTrigger;
    location: 'local' | 'remote';
    encryptionStatus: EncryptionStatus;
    fullPath?: string;
    remoteUrl?: string;
    deviceId?: string;
    deviceName?: string;
}
export interface RemoteBackupDeviceItem {
    deviceId: string;
    deviceName: string;
    count: number;
    isCurrent?: boolean;
}
/**
 * Cross-platform helper to resolve Tabby configuration directory
 */
export declare function getTabbyConfigDir(): string;
export declare class BackupService {
    private config;
    private notifications;
    private deviceIdentity;
    constructor(config: ConfigService, notifications: NotificationsService, deviceIdentity: DeviceIdentityService);
    getLocalBackupsDir(): string;
    ensureLocalBackupsDir(): string;
    listLocalBackups(): Promise<BackupSnapshotItem[]>;
    /**
     * Sanitize raw configuration YAML before saving backup or restoring.
     * Cleans accidental null bytes while preserving Tabby's native structure.
     */
    sanitizeConfigYaml(rawYaml: string): string;
    createLocalBackup(trigger?: BackupTrigger, overridePassword?: string): Promise<BackupSnapshotItem>;
    restoreLocalBackup(filename: string, customPassword?: string): Promise<void>;
    deleteLocalBackup(filename: string): Promise<void>;
    rotateLocalBackups(maxToKeep: number): Promise<void>;
    /**
     * Batch re-encrypt all local encrypted backups when master password changes
     */
    reEncryptAllLocalBackups(oldPass: string, newPass: string): Promise<{
        successCount: number;
        failCount: number;
    }>;
    getRemoteTargetDescription(): string;
    listRemoteBackups(targetDeviceId?: string): Promise<BackupSnapshotItem[]>;
    listRemoteBackupDevices(): Promise<RemoteBackupDeviceItem[]>;
    createRemoteBackup(trigger?: BackupTrigger, overridePassword?: string): Promise<BackupSnapshotItem>;
    uploadLocalSnapshotToRemote(item: BackupSnapshotItem): Promise<void>;
    restoreRemoteBackup(item: BackupSnapshotItem, customPassword?: string): Promise<void>;
    deleteRemoteBackup(itemOrFilename: BackupSnapshotItem | string, deviceId?: string): Promise<void>;
    rotateRemoteBackups(maxToKeep: number): Promise<void>;
    private getClusterDeviceNameMap;
    private getRemoteLocalBackupsDir;
    private listRemoteLocalBackups;
    private saveRemoteLocalFile;
    private getWebDAVAuthHeader;
    private getWebDAVBackupsUrl;
    private ensureWebDAVBackupsCollection;
    private ensureWebDAVDeviceCollection;
    private listRemoteWebDAVBackups;
    private listRemoteWebDAVBackupDevices;
    private uploadWebDAVFile;
    private downloadWebDAVFile;
    private downloadWebDAVFileByUrl;
    private deleteWebDAVFile;
    private deleteWebDAVFileByUrl;
}
