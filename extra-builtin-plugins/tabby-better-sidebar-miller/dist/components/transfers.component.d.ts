import './transfers.component.scss';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { SidebarPlusTransfersService, TransferEntry } from '../transfersRegistry.service';
import { SidebarPlusI18nService } from '../i18n';
/**
 * The transfer list, at the bottom of the sidebar.
 *
 * Deliberately compact — one line per transfer, no progress bar: the SFTP
 * design settled on a sober row (state, percentage, speed) back on 2026-07-29,
 * and the user asked for entries small enough to fit more of them in the same
 * space. The list scrolls past its cap rather than growing into the tree.
 *
 * Hidden entirely when there is nothing to show, like the active sessions and
 * tunnels blocks above it.
 */
export declare class SidebarPlusTransfersComponent {
    transfers: SidebarPlusTransfersService;
    private ngbModal;
    private i18n;
    collapsed: boolean;
    constructor(transfers: SidebarPlusTransfersService, ngbModal: NgbModal, i18n: SidebarPlusI18nService);
    /**
     * The session the user is looking at, or '' when none is focused.
     *
     * Rows whose own session differs carry a label saying so — see the
     * template. Their transfers keep running, and hiding them would be the one
     * way to lose sight of a transfer that still needs the user.
     */
    get currentSession(): string;
    /** Whether this row belongs to a session other than the one on screen. */
    isOtherSession(entry: TransferEntry): boolean;
    toggle(event: MouseEvent): void;
    /**
     * Asks before removing a still-running line, because removing one cancels
     * it (see `SidebarPlusTransfersService.remove()`). A finished/cancelled/
     * failed line has nothing left to lose, so it is removed outright — same
     * split as `clear()` below.
     */
    remove(entry: TransferEntry, event: MouseEvent): Promise<void>;
    /**
     * Asks before clearing when something is still running, because clearing
     * cancels it. With nothing active there is nothing to lose, so no question.
     */
    clear(event: MouseEvent): Promise<void>;
    trackById(_index: number, entry: TransferEntry): number;
}
