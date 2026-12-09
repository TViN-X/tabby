import { ConfigService, VaultService } from 'tabby-core';
import { SyncDeviceState, SyncMergeResult } from '../models/sync.model';
import { DeviceIdentityService } from './device-identity.service';
export declare class SyncMergerService {
    private config;
    private deviceIdentity;
    private vault?;
    constructor(config: ConfigService, deviceIdentity: DeviceIdentityService, vault?: VaultService);
    /**
     * Discover top-level third-party plugin configuration keys in `config.store`,
     * excluding Tabby core keys and `syncAndBackup`.
     */
    getDiscoverablePluginKeys(): string[];
    /**
     * Safely write a third-party plugin's settings into Tabby's `config.store`.
     * Handles `ConfigProxy` structural keys that expose only a getter (`get: () => proxy`)
     * by recursively assigning nested properties instead of reassigning the getter-only root.
     */
    applyPluginSettingToConfigStore(pluginKey: string, data: any): void;
    private assignConfigProperty;
    /**
     * Build the local device's current SyncDeviceState from Tabby config.store
     */
    buildLocalDeviceState(previousState?: SyncDeviceState | null): SyncDeviceState;
    /**
     * Merge remote cluster states into local state and update Tabby config.store.
     * Guarantees zero data loss via Lamport revisions and safe conflict forks.
     */
    mergeClusterStates(localState: SyncDeviceState, remoteStates: SyncDeviceState[]): Promise<{
        mergedState: SyncDeviceState;
        result: SyncMergeResult;
    }>;
}
