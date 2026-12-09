import { SettingsTabProvider } from 'tabby-settings';
import { TranslateService } from 'tabby-core';
/**
 * Settings Tab Provider for Tabby Sync & Backup
 * Registers a tab in the left settings navigation of Tabby
 */
export declare class SyncAndBackupSettingsTabProvider extends SettingsTabProvider {
    private translate;
    id: string;
    icon: string;
    title: string;
    weight: number;
    constructor(translate: TranslateService);
    getComponentType(): any;
}
