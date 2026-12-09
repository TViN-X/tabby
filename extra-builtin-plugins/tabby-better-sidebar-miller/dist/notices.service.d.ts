import { ToastrService } from 'ngx-toastr';
/**
 * Notifications that last long enough to be read.
 *
 * Goes to `ToastrService` directly rather than to `NotificationsService`, whose
 * `notice()` fixes the duration and offers no way to change it. The service is
 * the very one Tabby injects — `ngx-toastr` is a webpack external — so these
 * toasts stack with Tabby's own and look identical; only the timing differs.
 */
export declare class SidebarPlusNoticesService {
    private toastr;
    constructor(toastr: ToastrService);
    notice(text: string, details?: string): void;
    error(text: string, details?: string): void;
}
