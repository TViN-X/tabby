import { ConfigService, NotificationsService } from 'tabby-core';
import { SyncDeviceState, SyncClusterMember, SyncClusterRegistry } from '../models/sync.model';
import { DeviceIdentityService } from './device-identity.service';
export interface ConnectionTestResult {
    success: boolean;
    message: string;
    latencyMs?: number;
    serverInfo?: string;
    details?: string;
}
export interface SyncTargetConfig {
    provider: 'webdav' | 'local';
    webdavUrl?: string;
    webdavUsername?: string;
    webdavPassword?: string;
    webdavPath?: string;
    localSyncPath?: string;
}
export declare class SyncService {
    private config;
    private notifications;
    private deviceIdentity;
    constructor(config: ConfigService, notifications: NotificationsService, deviceIdentity: DeviceIdentityService);
    /**
     * Get active storage target configuration from store
     */
    getActiveTargetConfig(): SyncTargetConfig;
    /**
     * Ensure the sync directory structure exists in the storage target
     * Structure: <root>/sync/devices/
     */
    ensureSyncStructure(target: SyncTargetConfig): Promise<void>;
    /**
     * Publish local device state to devices/<deviceId>.json
     */
    publishDeviceState(target: SyncTargetConfig, state: SyncDeviceState): Promise<void>;
    /**
     * Decrypt remote device state payload if encrypted
     */
    private decryptDeviceState;
    /**
     * Read all device states in sync/devices/*.json across the cluster
     */
    fetchClusterDeviceStates(target: SyncTargetConfig): Promise<SyncDeviceState[]>;
    /**
     * Update or register current device in cluster.json
     */
    updateClusterRegistry(target: SyncTargetConfig, member: SyncClusterMember): Promise<SyncClusterRegistry>;
    /**
     * Read cluster.json registry from storage
     */
    fetchClusterRegistry(target: SyncTargetConfig): Promise<SyncClusterRegistry | null>;
    /**
     * Helper: Extract .json file hrefs from WebDAV PROPFIND multistatus XML
     */
    private extractJsonFileHrefs;
    /**
     * Helper: MKCOL for WebDAV collection creation
     */
    private webdavMkcol;
    /**
     * Helper: Normalize URL with trailing slash
     */
    private normalizeUrl;
    /**
     * Helper: HTTP Basic Auth Header
     */
    private getAuthHeader;
    /**
     * Test connection to configured or custom storage target
     */
    testConnection(target: SyncTargetConfig): Promise<ConnectionTestResult>;
    /**
     * Test local directory existence, permissions, and writability
     */
    private testLocalDirectory;
    /**
     * Test WebDAV server connectivity, authentication, and HTTP headers
     */
    private testWebDAV;
}
