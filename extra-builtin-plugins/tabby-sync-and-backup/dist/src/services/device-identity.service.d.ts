import { ConfigService } from 'tabby-core';
/**
 * Service responsible for managing device identity (UUID, Name, Platform)
 * and providing deterministic SHA-256 content hashing for sync entities.
 */
export declare class DeviceIdentityService {
    private config;
    private transientDeviceId?;
    constructor(config: ConfigService);
    /**
     * Get or create a persistent unique Device ID (UUID v4)
     */
    getDeviceId(): string;
    /**
     * Get the configured or auto-detected device name
     */
    getDeviceName(): string;
    /**
     * Update the device name and persist to config
     */
    setDeviceName(name: string): Promise<void>;
    /**
     * Detect current operating system platform
     */
    getPlatform(): string;
    /**
     * Generate a friendly default name for this device
     */
    detectDefaultDeviceName(): string;
    /**
     * Deterministic SHA-256 content hashing of any JS object or primitive.
     * Recursively sorts object keys so that key order does not affect the hash.
     */
    hashContent(data: any): string;
    /**
     * Generate RFC4122 v4 UUID
     */
    private generateUuid;
    /**
     * Recursively sort object keys and serialize to JSON
     */
    private canonicalStringify;
}
