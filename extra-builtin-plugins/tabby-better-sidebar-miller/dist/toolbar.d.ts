import { ToolbarButton, ToolbarButtonProvider } from 'tabby-core';
import { SidebarPlusSftpViewService } from './sftpView.service';
import { SidebarPlusI18nService } from './i18n';
export declare class SidebarPlusSftpToolbarProvider extends ToolbarButtonProvider {
    private view;
    private i18n;
    constructor(view: SidebarPlusSftpViewService, i18n: SidebarPlusI18nService);
    provide(): ToolbarButton[];
}
