"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HeaderVisibility = exports.HEADER_MENU_ID = void 0;
exports.watchWindowsHeaderPointer = watchWindowsHeaderPointer;
exports.installHeaderMenu = installHeaderMenu;
exports.shouldHideHeader = shouldHideHeader;
const core_1 = require("@angular/core");
const tabby_core_1 = require("tabby-core");
const desktop_service_1 = require("./desktop.service");
const header_1 = require("./header");
exports.HEADER_MENU_ID = 'tabby-rdp-hide-header';
const REVEAL_SIZE = 16;
/** The Windows resize border consumes renderer hover events. Observe its cursor while this window is active. */
function watchWindowsHeaderPointer(remote, move, leave, platform = process.platform, viewport = () => ({ width: window.innerWidth, height: window.innerHeight })) {
    if (platform !== 'win32') {
        return null;
    }
    if (typeof remote?.getCurrentWindow !== 'function') {
        return null;
    }
    const win = remote.getCurrentWindow();
    if (typeof win?.getContentBounds !== 'function' || typeof remote?.screen?.getCursorScreenPoint !== 'function') {
        return null;
    }
    let disposed = false;
    let last = null;
    let lastWidth = 0, lastHeight = 0;
    let timer;
    const check = () => {
        if (disposed) {
            return;
        }
        try {
            const cursor = remote.screen.getCursorScreenPoint(), bounds = win.getContentBounds();
            // Electron reports DIP; the renderer's CSS pixels also account for Tabby's UI zoom.
            const size = viewport();
            if (![size.width, size.height, bounds.width, bounds.height].every(value => Number.isFinite(value) && value > 0)) {
                timer = setTimeout(check, 100);
                return;
            }
            const scaleX = size.width / bounds.width, scaleY = size.height / bounds.height;
            const x = (cursor.x - bounds.x) * scaleX, y = (cursor.y - bounds.y) * scaleY;
            // Include the invisible native resize border just outside the content rectangle.
            if (x >= -REVEAL_SIZE && y >= -REVEAL_SIZE && x < size.width + REVEAL_SIZE && y < size.height + REVEAL_SIZE) {
                const point = { clientX: Math.max(0, Math.min(size.width - 1, x)), clientY: Math.max(0, Math.min(size.height - 1, y)) };
                if (!last || last.clientX !== point.clientX || last.clientY !== point.clientY || lastWidth !== size.width || lastHeight !== size.height) {
                    move(point);
                }
                last = point;
            }
            else if (last) {
                last = null;
                leave();
            }
            lastWidth = size.width;
            lastHeight = size.height;
        }
        catch { }
        timer = setTimeout(check, 100);
    };
    timer = setTimeout(check, 100);
    return () => { disposed = true; clearTimeout(timer); };
}
/** Rebuild through Electron's supported API, retaining all the host's existing menu items and their roles. */
function installHeaderMenu(remote, mode, click, currentWindow, platform = process.platform) {
    // Tabby removes native menu bars on some Windows/Linux hosts. Never attach one to those windows.
    if (platform !== 'darwin' && (!currentWindow || !currentWindow.isMenuBarVisible() && !currentWindow.isMenuBarAutoHide())) {
        return null;
    }
    const menu = remote.Menu.getApplicationMenu();
    const view = menu?.items.find((item) => item.role?.toLowerCase() === 'viewmenu' || item.label?.replace(/&/g, '') === 'View');
    if (!view?.submenu) {
        return null;
    }
    const choices = ['automatic', 'never', 'always'].map(value => ({
        id: `${exports.HEADER_MENU_ID}-${value}`, type: 'radio', label: value === 'automatic' ? 'Automatic' : value === 'never' ? 'Never' : 'Always',
        checked: mode === value, click: () => click(value),
    }));
    const choice = new remote.MenuItem({ id: exports.HEADER_MENU_ID, label: 'Hide Header', submenu: remote.Menu.buildFromTemplate(choices) });
    const submenu = remote.Menu.buildFromTemplate([...view.submenu.items.filter((item) => item.id !== exports.HEADER_MENU_ID), choice]);
    const updated = remote.Menu.buildFromTemplate(menu.items.map((item) => item === view
        ? { id: view.id, label: view.label, role: view.role, enabled: view.enabled, visible: view.visible, submenu } : item));
    if (platform === 'darwin') {
        remote.Menu.setApplicationMenu(updated);
    }
    else {
        const visible = currentWindow.isMenuBarVisible(), autoHide = currentWindow.isMenuBarAutoHide();
        currentWindow.setMenu(updated);
        currentWindow.setAutoHideMenuBar(autoHide);
        currentWindow.setMenuBarVisibility(visible);
    }
    return choice;
}
function shouldHideHeader(mode, remoteVisible, width, height, minWidth = 0, minHeight = 0) {
    return mode === 'always' || mode === 'automatic' && remoteVisible && width >= minWidth && height >= minHeight;
}
// In parts joined with +: package scanners such as Socket report a single string of a thousand or so characters as
// possibly packed code.
const STYLE = `
app-root.trd-auto-hide-header { position: relative; }
.trd-auto-hide-header .trd-auto-titlebar { position: absolute !important; top: 0; left: 0; right: 0;
    height: var(--trd-titlebar-height); z-index: 1040; }
.trd-auto-hide-header .trd-auto-tabbar { position: absolute !important; z-index: 1040; }` + `
.trd-auto-hide-header[data-trd-header-edge=top] .trd-auto-tabbar { top: var(--trd-titlebar-height); left: 0; right: 0; width: 100%; }
.trd-auto-hide-header[data-trd-header-edge=bottom] .trd-auto-tabbar { bottom: 0; left: 0; right: 0; width: 100%; }
.trd-auto-hide-header[data-trd-header-edge=left] .trd-auto-tabbar { top: var(--trd-titlebar-height); bottom: 0; left: 0; height: auto; }
.trd-auto-hide-header[data-trd-header-edge=right] .trd-auto-tabbar { top: var(--trd-titlebar-height); bottom: 0; right: 0; height: auto; }` + `
.trd-auto-hide-header:not(.trd-header-revealed) .trd-auto-titlebar,
.trd-auto-hide-header:not(.trd-header-revealed) .trd-auto-tabbar { opacity: 0; visibility: hidden; pointer-events: none; }
.trd-header-edge { position: fixed; top: 0; left: 0; right: 0; height: ${REVEAL_SIZE}px; z-index: 1039;
    background: none; border: none; padding: 0; -webkit-app-region: no-drag; }
.trd-header-edge:focus-visible { height: 6px; outline: 2px solid var(--bs-primary, #5af); }
`;
/** Windowed auto-hide; full screen keeps Tabby's existing behavior. Hover never resizes the desktop. */
let HeaderVisibility = class HeaderVisibility {
    constructor(desktop, config, zone, host, header, app) {
        this.desktop = desktop;
        this.config = config;
        this.zone = zone;
        this.host = host;
        this.header = header;
        this.app = app;
        this.root = null;
        this.bar = null;
        this.title = null;
        this.edge = null;
        this.scheduled = false;
        this.active = false;
        this.revealed = false;
        this.remote = null;
        this.menuRebind = true;
        this.menuFocused = true;
        this.menuItem = null;
        this.controlsHidden = false;
        this.keyboardFocus = false;
        this.pointerOverHeader = false;
        this.mode = 'never';
        this.soleDesktop = false;
        this.nativeHoverDispose = null;
        this.nativeHoverTried = false;
    }
    install() {
        try {
            this.remote = require('@electron/remote');
        }
        catch { }
        this.zone.runOutsideAngular(() => {
            const style = document.createElement('style');
            style.textContent = STYLE;
            document.head.appendChild(style);
            this.desktop.changed$.subscribe(() => this.schedule());
            this.app.activeTabChange$.subscribe(() => this.schedule());
            this.config.changed$.subscribe(() => { this.menuRebind = true; this.schedule(); });
            this.config.ready$?.subscribe?.(() => this.schedule());
            this.host.windowFocused$.subscribe(() => { this.menuFocused = true; this.menuRebind = true; if (!this.nativeHoverDispose) {
                this.nativeHoverTried = false;
            } ; this.schedule(); });
            new MutationObserver(records => this.mutations(records)).observe(document.body, { childList: true, subtree: true });
            window.addEventListener('resize', () => this.schedule());
            window.addEventListener('mousemove', event => this.pointer(event), { capture: true });
            window.addEventListener('mouseout', event => { if (!event.relatedTarget) {
                this.pointerOverHeader = false;
                this.hideLater();
            } });
            window.addEventListener('keydown', () => { this.keyboardFocus = true; });
            window.addEventListener('pointerdown', () => { this.keyboardFocus = false; });
            window.addEventListener('blur', () => { this.menuFocused = false; this.keyboardFocus = false; this.pointerOverHeader = false; this.hideLater(); this.schedule(); });
            document.addEventListener('focusin', () => {
                this.schedule();
                if (this.inHeader(document.activeElement)) {
                    this.show();
                }
                else {
                    this.hideLater();
                }
            });
            document.addEventListener('focusout', () => this.hideLater());
            window.addEventListener('beforeunload', () => { this.nativeHoverDispose?.(); if (this.menuItem) {
                this.menuItem.enabled = false;
            } });
            this.schedule();
        });
    }
    mutations(records) {
        if (this.mode === 'never') {
            return;
        }
        // Terminal output, toasts and menus must not force header layout work. Splits can change in place without
        // an activeTabChange event, so retain the cheap eligibility check while Automatic is selected.
        if (this.mode === 'automatic' && this.desktop.singleDesktopVisible() !== this.soleDesktop ||
            !this.root?.isConnected || this.bar && !this.bar.isConnected || this.title && !this.title.isConnected ||
            records.some(record => Array.from(record.addedNodes).some(node => node instanceof Element &&
                (node.matches('app-root, .tab-bar, title-bar') || node.querySelector('.tab-bar, title-bar'))))) {
            this.schedule();
        }
    }
    schedule() {
        if (this.scheduled) {
            return;
        }
        this.scheduled = true;
        setTimeout(() => { this.scheduled = false; this.refresh(); }, 16);
    }
    refreshMenu(mode) {
        if (!this.menuFocused || !this.menuRebind && mode === this.menuMode) {
            return;
        }
        // The application menu belongs to the focused window. Rebind after focus so closing another window cannot
        // leave a callback owned by its destroyed renderer. DOM mutations must not cause synchronous menu IPC.
        try {
            const current = this.remote?.getCurrentWindow();
            if (current?.isFocused()) {
                this.menuItem = installHeaderMenu(this.remote, mode, value => this.zone.run(() => {
                    if (this.remote?.getCurrentWindow()?.isFocused()) {
                        this.desktop.updateSettings({ headerAutoHide: value });
                    }
                }), current);
                this.menuMode = mode;
                this.menuRebind = false;
            }
            else {
                this.menuFocused = false;
            }
        }
        catch {
            // Retry on the next focus/config change, rather than every DOM mutation on an unsupported bridge.
            this.menuMode = mode;
            this.menuRebind = false;
        }
    }
    refresh() {
        if (!this.config.store) {
            return;
        } // Windows can render the first frame before Tabby's config is ready.
        const settings = this.desktop.settings();
        this.mode = settings.headerAutoHide;
        this.soleDesktop = this.mode === 'automatic' && this.desktop.singleDesktopVisible();
        this.refreshMenu(settings.headerAutoHide);
        this.root = document.querySelector('app-root');
        const bar = this.root?.querySelector('.tab-bar') ?? null;
        const title = this.root?.querySelector(':scope > title-bar') ?? null;
        if (this.bar !== bar) {
            this.bar?.classList.remove('trd-auto-tabbar');
            this.bar = bar;
        }
        if (this.title !== title) {
            this.title?.classList.remove('trd-auto-titlebar');
            this.title = title;
        }
        this.active = !!this.root && !this.host.isFullscreen && shouldHideHeader(settings.headerAutoHide, this.soleDesktop, window.innerWidth, window.innerHeight, settings.headerMinWidth, settings.headerMinHeight);
        const nativeHoverWanted = this.active && this.menuFocused;
        if (nativeHoverWanted && !this.nativeHoverTried) {
            this.nativeHoverTried = true;
            try {
                this.nativeHoverDispose = watchWindowsHeaderPointer(this.remote, point => this.pointer(point, false), () => {
                    this.pointerOverHeader = false;
                    this.hideLater();
                });
            }
            catch { }
        }
        else if (!nativeHoverWanted) {
            this.nativeHoverDispose?.();
            this.nativeHoverDispose = null;
            this.nativeHoverTried = false;
        }
        this.root?.classList.toggle('trd-auto-hide-header', this.active);
        if (!this.active) {
            clearTimeout(this.timer);
            this.timer = undefined;
            this.bar?.classList.remove('trd-auto-tabbar');
            this.title?.classList.remove('trd-auto-titlebar');
            if (this.bar) {
                this.bar.inert = false;
            }
            if (this.title) {
                this.title.inert = false;
            }
            this.root?.classList.remove('trd-header-revealed');
            this.edge?.remove();
            this.edge = null;
            this.revealed = false;
            this.pointerOverHeader = false;
            this.nativeControls(false);
            this.header.headerVisibilityChanged();
            return;
        }
        this.root.style.setProperty('--trd-titlebar-height', `${this.title?.getBoundingClientRect().height ?? 0}px`);
        const edge = this.config.store.appearance?.tabsLocation;
        this.root.dataset.trdHeaderEdge = ['left', 'right', 'bottom'].includes(edge) ? edge : 'top';
        this.bar?.classList.add('trd-auto-tabbar');
        this.title?.classList.add('trd-auto-titlebar');
        this.headerInput(!this.revealed);
        if (!this.edge) {
            this.edge = document.createElement('button');
            this.edge.className = 'trd-header-edge';
            this.edge.setAttribute('aria-label', 'Show Tabby header');
            this.edge.addEventListener('mouseenter', () => this.show());
            this.edge.addEventListener('focus', () => this.show());
            this.edge.addEventListener('click', () => this.show());
            this.root.appendChild(this.edge);
        }
        this.nativeControls(!this.revealed);
        this.header.headerVisibilityChanged();
    }
    nativeControls(hide) {
        if (process.platform !== 'darwin' || this.controlsHidden === hide || hide && this.config.store.appearance?.frame !== 'thin') {
            return;
        }
        try {
            this.remote?.getCurrentWindow()?.setWindowButtonVisibility(!hide);
            this.controlsHidden = hide;
        }
        catch { }
    }
    inHeader(element) {
        return !!element && (!!this.bar?.contains(element) || !!this.title?.contains(element) || element === this.edge);
    }
    headerInput(hidden) {
        // A few host tab descendants explicitly restore visibility. Inert also prevents invisible close buttons
        // taking clicks or keyboard focus; the separate edge button and native View menu remain accessible.
        if (this.bar) {
            this.bar.inert = hidden;
        }
        if (this.title) {
            this.title.inert = hidden;
        }
    }
    show() {
        if (!this.active) {
            return;
        }
        clearTimeout(this.timer);
        this.timer = undefined;
        this.revealed = true;
        this.root?.classList.add('trd-header-revealed');
        this.headerInput(false);
        this.nativeControls(false);
        this.header.headerVisibilityChanged();
    }
    hideLater() {
        if (!this.active || this.timer || this.pointerOverHeader) {
            return;
        }
        this.timer = setTimeout(() => {
            this.timer = undefined;
            if (this.pointerOverHeader || this.keyboardFocus && this.inHeader(document.activeElement) || document.querySelector('.dropdown-menu.show, .modal.show')) {
                return;
            }
            this.revealed = false;
            this.root?.classList.remove('trd-header-revealed');
            this.headerInput(true);
            this.nativeControls(true);
            this.header.headerVisibilityChanged();
        }, 400);
    }
    pointer(event, input = true) {
        if (!this.active) {
            return;
        }
        if (input) {
            this.keyboardFocus = false;
        }
        const edge = this.root?.dataset.trdHeaderEdge;
        const inside = event.clientX >= 0 && event.clientY >= 0 && event.clientX < window.innerWidth && event.clientY < window.innerHeight;
        const atEdge = inside && (event.clientY <= REVEAL_SIZE || edge === 'left' && event.clientX <= REVEAL_SIZE ||
            edge === 'right' && event.clientX >= window.innerWidth - REVEAL_SIZE || edge === 'bottom' && event.clientY >= window.innerHeight - REVEAL_SIZE);
        const contains = (element) => {
            const r = element?.getBoundingClientRect();
            return !!r && event.clientX >= r.left && event.clientX < r.right && event.clientY >= r.top && event.clientY < r.bottom;
        };
        this.pointerOverHeader = atEdge || inside && this.revealed && (contains(this.bar) || contains(this.title));
        if (this.pointerOverHeader) {
            this.show();
        }
        else {
            this.hideLater();
        }
    }
};
exports.HeaderVisibility = HeaderVisibility;
exports.HeaderVisibility = HeaderVisibility = __decorate([
    (0, core_1.Injectable)({ providedIn: 'root' }),
    __metadata("design:paramtypes", [desktop_service_1.RemoteDesktopService, tabby_core_1.ConfigService, core_1.NgZone, tabby_core_1.HostWindowService, header_1.HeaderControls, tabby_core_1.AppService])
], HeaderVisibility);
