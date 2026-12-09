import { ConfigService } from 'tabby-core';
/** Where the SFTP view is rendered. */
export type SftpPlacement = 'sidebar' | 'right';
/**
 * Where the SFTP view lives, and whether it is showing.
 *
 * State rather than a flag on the tree component, because the view has two
 * possible hosts — the sidebar it used to replace, or a full-height dock at the
 * right of the window — and only one of them may exist at a time: behind it
 * sits a cache of one panel per SSH tab, and each panel opens an SFTP channel
 * that never closes on its own. Both hosts read the same flag from here.
 *
 * Mutable fields, not observables: every writer is a click or a hotkey, which
 * runs inside the Angular zone, so a change detection pass follows on its own.
 */
export declare class SidebarPlusSftpViewService {
    private config;
    visible: boolean;
    constructor(config: ConfigService);
    /**
     * `right` unless the configuration says otherwise — and also when it says
     * nothing at all, which is the case for every configuration written before
     * this setting existed. The dock is the placement that gives a file table
     * the room a file table needs.
     */
    get placement(): SftpPlacement;
    get inDock(): boolean;
    /**
     * Whether the transfer list belongs to the dock right now.
     *
     * It rides with the SFTP panel while that panel is on screen and falls back
     * to the sidebar the moment it is collapsed: a transfer keeps running
     * whether or not anyone is looking, and losing sight of it is exactly the
     * moment it matters. Only one host renders it at a time.
     */
    get transfersInDock(): boolean;
    show(): void;
    hide(): void;
    toggle(): void;
    /**
     * The toolbar button that toggles this view lives in Tabby's tab bar, a
     * component this plugin does not own: a class on `<body>` is the one handle
     * its stylesheet has on it, and it is what gives the button a pressed state
     * instead of leaving it indistinguishable from an action.
     */
    private set;
}
