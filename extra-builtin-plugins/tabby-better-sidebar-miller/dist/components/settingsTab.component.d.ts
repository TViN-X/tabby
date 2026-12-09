import './settingsTab.component.scss';
import './settingsNav.scss';
import { NgZone } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ConfigService } from 'tabby-core';
import { SidebarSnippet } from '../configProvider';
import { SidebarPlusEditorService } from '../editorLauncher.service';
import { SidebarPlusI18nService } from '../i18n';
import { SidebarPlusSnippetsService } from '../snippets.service';
export declare class SidebarPlusSettingsTabComponent {
    private editors;
    private config;
    private snippetsService;
    private ngbModal;
    private zone;
    private i18n;
    /**
     * Tabby's own settings pages carry it — it is what gives the page its
     * padding and max width. Dropped when this page is mounted as a tab of the
     * unified "Better Tabby" panel (BetterPanelEmbedded token present): the
     * host carries the layout then.
     */
    contentBox: boolean;
    /** Lifts the 600 px cap Tabby puts on `.content-box`, so the feature cards can sit on two columns (settingsNav.scss). */
    widePage: boolean;
    /**
     * The page to open on, set by whoever is about to open this tab and read
     * once here.
     *
     * Static because the component does not exist yet at that point: the
     * sidebar's "Gérer la bibliothèque…" asks Tabby for the settings tab, and
     * Angular builds this only once the tab is shown. Reset on read so it
     * cannot pin the page for every later visit.
     */
    static requestedSection: 'general' | 'features' | 'snippets' | null;
    /** Which page of this tab is showing. Deliberately not persisted: a reading position, not a preference. */
    section: 'general' | 'features' | 'snippets';
    /**
     * The feature cards, in the order the page shows them. The grouped layout
     * walks the groups; the flat one walks `featureCards`, the same cards in
     * the same order with the group titles left out.
     */
    readonly featureGroups: {
        id: 'profiles' | 'ssh' | 'sftp';
        icon: string;
        cards: string[];
    }[];
    readonly featureCards: string[];
    /**
     * How the feature cards are laid out. Per machine, in localStorage, like
     * the sidebar's width: a way of reading the page, not a setting of the
     * plugin, so it has no business in the synced config.
     */
    featureLayout: 'grouped' | 'flat';
    editorPath: string;
    /** The snippet open in the editor, `null` when the list is showing. A blank `id` means it is new. */
    draft: SidebarSnippet | null;
    constructor(editors: SidebarPlusEditorService, config: ConfigService, snippetsService: SidebarPlusSnippetsService, ngbModal: NgbModal, zone: NgZone, i18n: SidebarPlusI18nService, embedded: unknown);
    /** `href='#'` is what gives the tabs their pointer and focus behaviour; without this the page would jump to the top on every click. */
    setSection(section: 'general' | 'features' | 'snippets', event: Event): void;
    setFeatureLayout(layout: 'grouped' | 'flat'): void;
    groupTitle(id: string): string;
    get lblPageTitle(): string;
    get lblPageSubtitle(): string;
    get lblGeneral(): string;
    get lblFeatures(): string;
    get lblShowSidebar(): string;
    get lblShowSidebarHint(): string;
    get lblShowSidebarDesc(): string;
    get lblHideTransfersMenu(): string;
    get lblHideTransfersMenuHint(): string;
    get lblHideTransfersMenuDesc(): string;
    get lblWrapNames(): string;
    get lblWrapNamesHint(): string;
    get lblWrapOff(): string;
    get lblWrapTwo(): string;
    get lblWrapAll(): string;
    get lblWrapNamesDesc(): string;
    get lblFeaturesIntro(): string;
    get lblLayoutGrouped(): string;
    get lblLayoutFlat(): string;
    get lblGroupProfiles(): string;
    get lblGroupSsh(): string;
    get lblGroupSftp(): string;
    get lblNeedsSftp(): string;
    get lblTunnels(): string;
    get lblTunnelsHint(): string;
    get lblTunnelsDesc(): string;
    get lblUnavailable(): string;
    get lblWorkspaces(): string;
    get lblWorkspacesHint(): string;
    get lblWorkspacesDesc(): string;
    get lblPresentation(): string;
    get lblPresentationHint(): string;
    get lblPresentationDesc(): string;
    get lblModeTabs(): string;
    get lblModeDropdown(): string;
    get lblActiveToggle(): string;
    get lblActiveToggleHint(): string;
    get lblActiveToggleDesc(): string;
    get lblFilterBar(): string;
    get lblFilterBarHint(): string;
    get lblFilterBarDesc(): string;
    get lblSplitSide(): string;
    get lblSplitSideHint(): string;
    get lblSplitSideDesc(): string;
    get lblSideRight(): string;
    get lblSideBelow(): string;
    get lblSideLeft(): string;
    get lblSideAbove(): string;
    get lblClearOnLaunch(): string;
    get lblClearOnLaunchDesc(): string;
    get lblFuzzy(): string;
    get lblFuzzyHint(): string;
    get lblFuzzyDesc(): string;
    get lblSnippetsHint(): string;
    get lblSnippetsDesc(): string;
    get lblNotes(): string;
    get lblNotesHint(): string;
    get lblNotesDesc(): string;
    get lblRecentProfiles(): string;
    get lblRecentProfilesHint(): string;
    get lblRecentProfilesDesc(): string;
    get lblActiveSessions(): string;
    get lblActiveSessionsHint(): string;
    get lblActiveSessionsDesc(): string;
    get lblPing(): string;
    get lblPingHint(): string;
    get lblPingDesc(): string;
    get lblSftp(): string;
    get lblSftpHint(): string;
    get lblSftpDesc(): string;
    get lblTabWidth(): string;
    get lblTabWidthHint(): string;
    get lblTabWidthDefault(): string;
    get lblTabWidthCompact(): string;
    get lblTabWidthTight(): string;
    /** Current tab width setting, resolved through the same helper the tabs service uses. */
    get tabWidth(): string;
    setTabWidth(value: string): Promise<void>;
    get lblToolbar(): string;
    get lblToolbarHint(): string;
    get lblToolbarInline(): string;
    get lblToolbarGrouped(): string;
    /** `grouped` unless the configuration says otherwise — see the chrome stylesheet. */
    get tabBarButtons(): string;
    setTabBarButtons(value: string): Promise<void>;
    get lblPlacement(): string;
    get lblPlacementHint(): string;
    get lblPlacementRight(): string;
    get lblPlacementSidebar(): string;
    /** Where the SFTP view lives, `right` unless the configuration says otherwise. */
    get sftpPlacement(): string;
    setSftpPlacement(value: string): Promise<void>;
    get lblEditor(): string;
    get lblEditorHint(): string;
    get lblEditorDesc(): string;
    get lblEditorPlaceholder(): string;
    get lblBrowse(): string;
    get lblClear(): string;
    get lblDragOut(): string;
    get lblDragOutHint(): string;
    get lblDragOutDesc(): string;
    get lblAutoRefresh(): string;
    get lblAutoRefreshHint(): string;
    get lblAutoRefreshDesc(): string;
    get lblAutoReturn(): string;
    get lblAutoReturnHint(): string;
    get lblAutoReturnDesc(): string;
    get lblDeleteDefault(): string;
    get lblDeleteDefaultHint(): string;
    get lblDeleteApplies(): string;
    get lblDeleteRightClick(): string;
    get lblDeleteEscape(): string;
    get lblKeyDel(): string;
    get lblKeyEsc(): string;
    get lblOptionCancel(): string;
    get lblOptionConfirm(): string;
    get lblDateFormat(): string;
    get lblDateFormatHint(): string;
    get lblDateFormatDesc(): string;
    get lblDateLocale(): string;
    get lblDateDmy(): string;
    get lblDateIso(): string;
    get lblTransfers(): string;
    get lblTransfersHint(): string;
    get lblTransfersDesc(): string;
    get lblSnippetsIntro(): string;
    get lblNoSnippets(): string;
    get lblUnusedSummary(): string;
    get lblUnusedDetail(): string;
    get lblAttachedNowhere(): string;
    get lblEdit(): string;
    get lblDelete(): string;
    get lblNewSnippet(): string;
    get lblName(): string;
    get lblNameDesc(): string;
    get lblNamePlaceholder(): string;
    get lblCommand(): string;
    get lblCommandUse(): string;
    get lblCommandRequired(): string;
    get lblCommandDefault(): string;
    get lblSave(): string;
    get lblCancel(): string;
    get lblDraftWarning(): string;
    /** The per-row "rattaché à N élément(s)" caption — a method because it needs the row's snippet. */
    attachedToLabel(snippet: SidebarSnippet): string;
    get snippets(): SidebarSnippet[];
    /** What a deletion would take away, stated before it is done rather than discovered afterwards. */
    attachmentCount(snippet: SidebarSnippet): number;
    /** The placeholders a command reads, listed under it so the library says what each will ask of a profile. */
    variablesOf(snippet: SidebarSnippet): {
        name: string;
        required: boolean;
    }[];
    /**
     * Snippets attached nowhere.
     *
     * Each row already says so on its own; this is the count, and it only
     * shows up once there is something to clean. Detaching is the everyday
     * gesture and deleting is not, so the library fills up with experiments
     * that nothing points at any more — worth surfacing, not worth nagging
     * about.
     */
    get unusedCount(): number;
    newSnippet(): void;
    editSnippet(snippet: SidebarSnippet): void;
    cancelEdit(): void;
    /** An edit changes the command everywhere it is attached — the page says so next to the button. */
    saveDraft(): Promise<void>;
    /**
     * Deletes the command outright, once confirmed.
     *
     * Confirmed and not undoable: the count of what it would take away is the
     * whole point of asking, and it is knowable *before* rather than after.
     * The plugin's own modal rather than a system dialog (piège #42), with the
     * cautious button focused — a reflex Entrée must not delete.
     */
    deleteSnippet(snippet: SidebarSnippet): Promise<void>;
    get enabled(): boolean;
    setEnabled(value: boolean): Promise<void>;
    /**
     * Whether a block is on — its switch ticked *and* the host still able to
     * carry it.
     *
     * Both halves in one call because the template needs the conjunction
     * everywhere: it drives the toggle's state and the `*ngIf` on the options
     * the block owns. `requires` is the precondition id of hostCompat.ts, absent
     * for blocks that depend on nothing beyond the plugin itself.
     */
    get terminalTabTagsEnabled(): boolean;
    get workspaceTabsEnabled(): boolean;
    blockOn(key: string, requires?: string): boolean;
    /** The SFTP view switched on and carried by the host: what its card's options and the transfers card hang on. */
    get sftpOn(): boolean;
    /** The transfer manager only exists under the SFTP view; its own switch is kept as set while that view is off. */
    get transfersOn(): boolean;
    /** Whether the host still provides a precondition. No id means nothing to require. */
    hostHas(id?: string): boolean;
    /**
     * Stores the user's own answer, and only that.
     *
     * A block the host can no longer carry is shown unavailable with its switch
     * left as it was, never rewritten to false: that setting is the user's
     * choice, and overwriting it would lose it the day the host provides the
     * component again.
     */
    setBlock(key: string, value: boolean): Promise<void>;
    get searchSplitSide(): string;
    setSearchSplitSide(value: string): Promise<void>;
    get searchClearOnLaunch(): boolean;
    setSearchClearOnLaunch(value: boolean): Promise<void>;
    get searchFuzzy(): boolean;
    setSearchFuzzy(value: boolean): Promise<void>;
    get workspaceSelectorMode(): string;
    setWorkspaceSelectorMode(value: string): Promise<void>;
    get dragOutFolders(): boolean;
    setDragOutFolders(value: boolean): Promise<void>;
    get deleteDefaultButton(): string;
    setDeleteDefaultButton(value: string): Promise<void>;
    get dateFormat(): string;
    /** Applied at once: the date format is part of the SFTP listing's row cache signature, no folder change needed. */
    setDateFormat(value: string): Promise<void>;
    get hideNativeTransfersMenu(): boolean;
    /**
     * No repaint to force here: the class on `body` is applied by
     * SidebarPlusMountService, which is already listening to `config.changed$`.
     */
    setHideNativeTransfersMenu(value: boolean): Promise<void>;
    /** The three choices of the setting (#18), over two keys: wrapNames, then wrapNamesUnlimited. */
    get wrapMode(): 'off' | 'two' | 'all';
    /** Applied by the tree's own host bindings, which read both keys on every change detection pass. */
    setWrapMode(value: string): Promise<void>;
    get autoRefreshSeconds(): number;
    /** Clamped to whole seconds and never negative; 0 is the documented "off". */
    setAutoRefreshSeconds(value: unknown): Promise<void>;
    get autoReturnToProfiles(): boolean;
    setAutoReturnToProfiles(value: boolean): Promise<void>;
    get pingIntervalSeconds(): number;
    /** Same clamping as the auto-refresh above: whole seconds, never negative, 0 being the documented "off". */
    setPingIntervalSeconds(value: unknown): Promise<void>;
    save(): Promise<void>;
    /**
     * `zone.run()` around the state change, not around the await: the picker
     * resolves outside Angular's zone, so assigning `editorPath` on the way
     * back updates the field without repainting it (piège #41).
     */
    browse(): Promise<void>;
    clear(): Promise<void>;
    get canOpenWith(): boolean;
}
