import { SidebarPlusWorkspaceTabsService } from './workspaceTabs.service';
import { SidebarPlusMountService } from './mount.service';
import { SidebarPlusHotkeyService } from './hotkeys';
import { SidebarPlusTempFilesService } from './tempFiles.service';
import { SidebarPlusI18nService } from './i18n';
export default class SidebarPlusModule {
    constructor(mount: SidebarPlusMountService, workspaceTabs: SidebarPlusWorkspaceTabsService, hotkeys: SidebarPlusHotkeyService, temp: SidebarPlusTempFilesService, i18n: SidebarPlusI18nService);
}
