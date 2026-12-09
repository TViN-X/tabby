import { SidebarPlusI18nService } from './i18n';
import { NgZone, OnDestroy } from '@angular/core';
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core';
/** The `tabWidth` setting, with the value an unset or unknown one means. */
export declare function tabWidthSetting(value: unknown): 'default' | 'compact' | 'tight';
/** Filters headers without removing tabs from Tabby: recovery, shutdown and sessions keep all tabs. */
export declare class SidebarPlusWorkspaceTabsService implements OnDestroy {
    private app;
    private config;
    private zone;
    private i18n;
    private workspaceId;
    /** Workspace each tab was opened in: the fallback when its profile or folder claims none. */
    private owners;
    /**
     * Session → workspace records from the last run, in tab order. Keyed by the
     * profiles behind a tab, which is all that survives recovery: two sessions of the
     * same profile are told apart by their position, never by the profile alone.
     */
    /** Profile and folder index caches, keyed on the config arrays they were built from. */
    private profileIndex?;
    private groupIndex?;
    private inferenceCache;
    private saved?;
    private restoreCursor;
    private restoreDrifted;
    private restoreAttempted;
    private written?;
    private lastActive;
    private subscription;
    private connectionSubscriptions;
    private observer?;
    private pending?;
    private changingFocus;
    private navigationDirection;
    private observedStrip?;
    private applied;
    /** When the header count last disagreed with `app.tabs`, and how long that is allowed to last. */
    private mismatchSince;
    private static readonly MISMATCH_GRACE_MS;
    private dragging;
    private interacted;
    private revealActive;
    private resizeObserver?;
    private navigation?;
    visibilityRevision: number;
    constructor(app: AppService, config: ConfigService, zone: NgZone, i18n: SidebarPlusI18nService);
    setWorkspace(id: string): void;
    get filtersSessions(): boolean;
    isSessionVisible(tab: BaseTabComponent): boolean;
    private currentWorkspace;
    private enabled;
    private panes;
    private profileOwner;
    /**
     * Profiles by id, rebuilt only when the config hands over a new list.
     *
     * `config.store.profiles.find()` used to run once per pane per evaluation —
     * and ownership is evaluated for every tab on every sync, so a forty-tab
     * window was doing thousands of linear scans of the profile list.
     */
    private profileById;
    /** Parent of a folder id, from the same kind of index — the ancestor walks above run per pane per sync. */
    private parentOf;
    /**
     * The exclusion-based owner of one profile, or undefined when no single
     * workspace is left or several are.
     *
     * Memoised per profile and ancestor set until the workspace list changes:
     * it walks every workspace against every exclusion, and a sidebar with a
     * dozen workspaces re-ran that for every session on every sync.
     */
    private inferredOwner;
    private visible;
    /** Workspace a tab belongs to, or undefined when nothing ties it to one. */
    private owner;
    /**
     * A tab the user opens belongs to the workspace they are in, unless its profile
     * or folder already says otherwise; the association is stored so that the same
     * session comes back to the same workspace after a restart.
     */
    private claimOpened;
    /** Recovery ends when the user first touches the window: that is a user-opened tab. */
    private listenForInteraction;
    private markInteracted;
    /** A restored session closed before its profile is ready would otherwise leave no record. */
    private listenForShutdown;
    private flushOwners;
    private hasProfile;
    private workspaceExists;
    /** Durable identity of a session: the profiles behind its panes. */
    private sessionKey;
    /**
     * The workspace recorded for this session on the previous run. Tabby recovers the
     * saved tabs in the order they had, so position tells apart the sessions that
     * share a profile, and a tab that failed to recover only shifts the cursor until
     * the next matching key. Sessions whose pane has no profile id are matched by
     * position alone, which is why they are only ever taken in order.
     */
    private takeRestored;
    private savedOwners;
    /** Records where every open tab belongs, in tab order, for the next start. */
    private writeOwners;
    private needsHeaders;
    private watchHeaderStrip;
    /**
     * How long a burst of events is given to settle before the strip is
     * re-examined.
     *
     * A tab opening is not one event: `tabsChanged$`, `activeTabChange$`, a
     * title change, and — the noisy one — a `ResizeObserver` firing on every
     * frame of Tabby's open animation as the strip grows. At 0ms that was one
     * full `sync()` per frame: a DOM query, per-header tag work, a forced layout
     * to reveal the new tab, and a `localStorage` write, all while the shell
     * itself is starting. One trailing pass after the burst does the same job.
     */
    private static readonly SYNC_DELAY_MS;
    private schedule;
    private removeNavigation;
    private installNavigation;
    private revealSelectedHeader;
    private syncHeaderTags;
    private sync;
    ngOnDestroy(): void;
}
