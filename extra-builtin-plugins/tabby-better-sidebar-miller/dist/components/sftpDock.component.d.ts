import './sftpDock.component.scss';
import { ConfigService } from 'tabby-core';
import { SidebarPlusSftpViewService } from '../sftpView.service';
/**
 * The SFTP view as a full-height column at the right of the window, beside a
 * sidebar that keeps the profile tree.
 *
 * Mounted by `SidebarPlusMountService` as the last child of Tabby's own
 * `.window` flex row — the same trick the sidebar uses at the front of it. The
 * panel inside is `SidebarPlusSftpComponent`, unchanged: it caches one panel per
 * SSH tab and that cache must survive collapsing the dock, so the element is
 * hidden rather than destroyed.
 */
export declare class SidebarPlusSftpDockComponent {
    private view;
    private config;
    constructor(view: SidebarPlusSftpViewService, config: ConfigService);
    /** Same rule as the sidebar's own `showTransfers`: the panel has to be on, and its transfer block too. */
    get showTransfers(): boolean;
    get visible(): boolean;
    hide(): void;
    /**
     * Collapsed means `display: none`, not `*ngIf`: destroying the component
     * would destroy its panel cache with it, and rebuilding one opens a fresh
     * SFTP channel that nothing ever closes. It also takes the dock out of the
     * flex row, so the terminal area gets the width back immediately.
     */
    get display(): string;
    width: number;
    /** A window resized smaller must not leave a dock wider than the room it has. */
    onWindowResize(): void;
    private static windowCap;
    private resizing;
    private startX;
    private startWidth;
    private saveTimer;
    private static readWidth;
    startResize(event: MouseEvent): void;
    onMouseMove(event: MouseEvent): void;
    stopResize(): void;
    private scheduleSave;
    private flushSave;
}
