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
exports.RemoteDesktopHelp = exports.esc = exports.TROUBLESHOOTING = exports.TROUBLESHOOTING_URL = exports.SETTINGS_TAB_ID = exports.HOTKEYS = exports.TOGGLE_HOTKEY = void 0;
exports.entryFor = entryFor;
exports.hotkeyLabel = hotkeyLabel;
const core_1 = require("@angular/core");
const rxjs_1 = require("rxjs");
const tabby_core_1 = require("tabby-core");
const tabby_settings_1 = require("tabby-settings");
exports.TOGGLE_HOTKEY = 'remote-desktop-toggle';
/**
 * The plugin's hotkeys (Settings › Hotkeys, and the Remote Desktop page), all `remote-desktop-*`: they fire while a
 * desktop has the keyboard too (see DesktopKeyboard). Only the switch has a default binding.
 */
exports.HOTKEYS = [
    { id: exports.TOGGLE_HOTKEY, name: 'Switch between the desktop and the console' },
    { id: 'remote-desktop-view-only', name: 'View only (on or off)' },
    { id: 'remote-desktop-screenshot', name: 'Save a screenshot' },
    { id: 'remote-desktop-ctrl-alt-del', name: 'Send Ctrl+Alt+Del' },
    { id: 'remote-desktop-type-into-all', name: 'Type into all desktops in the tab (on or off)' },
    { id: 'remote-desktop-paste-to-all', name: 'Paste to all desktops in the tab' },
    { id: 'remote-desktop-connection-status', name: 'Show connection status (on or off)' },
    { id: 'remote-desktop-disconnect', name: 'Disconnect the desktop' },
];
/** The plugin's page in Tabby's settings (see settingsPage.ts). */
exports.SETTINGS_TAB_ID = 'remote-desktop';
exports.TROUBLESHOOTING_URL = 'https://github.com/meanaverage/tabby-rdp/blob/main/TROUBLESHOOTING.md';
exports.TROUBLESHOOTING = [
    {
        id: 'certificate',
        title: 'A certificate this computer can\'t verify, or one that has changed',
        match: /certificate/i,
    },
    {
        id: 'sign-in',
        title: 'Wrong user name or password',
        match: /sign-in|sign in|password|user name/i,
    },
    {
        id: 'no-desktop',
        title: 'No desktop found on a Linux host',
        match: /GNOME|xrdp|grdctl|headless/i,
    },
    {
        id: 'unreachable',
        title: 'Can\'t reach a Windows desktop',
        match: /refused|timed out|timeout|unreachable|ECONN|EHOST|no route|could not connect|couldn't connect/i,
    },
    {
        id: 'reconnecting',
        title: 'It keeps reconnecting',
        match: /reconnect|connection lost/i,
    },
    {
        id: 'picture',
        title: 'The picture is blurry or slow',
        match: /H\.264|decod|video/i,
    },
    {
        id: 'sound',
        title: 'No sound, or the microphone isn\'t heard',
    },
    {
        id: 'nested-ssh',
        title: 'I typed ssh to another machine in a terminal',
    },
    {
        id: 'extra-monitor',
        title: 'The desktop is open somewhere else',
        match: /open somewhere else|opened somewhere else/,
    },
];
/** The troubleshooting entry that explains a message, if one does. */
function entryFor(message) {
    return exports.TROUBLESHOOTING.find(e => e.match?.test(message)) ?? null;
}
/** A hotkey as Tabby stores it ('⌘-Shift-G', or a sequence) as it reads on this platform: ⌘⇧G, Ctrl+Shift+G. */
/** Text for HTML: config values (a hotkey, a desktop's name) are text, never markup. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
exports.esc = esc;
function hotkeyLabel(binding) {
    const first = Array.isArray(binding) ? binding[0] : null;
    // Text only: the config may hold anything, and this runs for the settings page and the first-connect tip.
    const strokes = (Array.isArray(first) ? first : [first]).filter((s) => typeof s === 'string');
    if (!strokes.length) {
        return null;
    }
    const mac = process.platform === 'darwin';
    // A Map, not an object literal: a part named 'constructor' or 'toString' would find what objects inherit.
    const MAC = new Map([['Shift', '⇧'], ['Alt', '⌥'], ['Ctrl', '⌃'], ['Meta', '⌘'], ['Cmd', '⌘']]);
    return strokes.map(s => s.split('-').map(k => mac ? MAC.get(k) ?? k : k).join(mac ? '' : '+')).join(', ');
}
const TIP_STYLE = `
.trd-tip { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 2; max-width: min(560px, 90%);
    display: flex; gap: 12px; align-items: center; padding: 10px 12px 10px 14px; border-radius: 8px; font-size: 12px;
    line-height: 1.5; color: #e6e6e6; background: rgba(28, 28, 30, 0.94); box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
    animation: trd-tip-in 0.2s ease-out; }
.trd-tip kbd { padding: 0 4px; border-radius: 3px; background: rgba(255, 255, 255, 0.12); color: inherit; font-size: 11px; }
.trd-tip-actions { display: flex; gap: 6px; flex: none; }
.trd-tip-actions button { font-size: 12px; padding: 2px 10px; }
.trd-note { z-index: 40; }
@keyframes trd-tip-in { from { opacity: 0; transform: translate(-50%, 6px); } }
`;
/**
 * Help that comes to the user: the plugin's settings page, opened at a section, and one tip the first time a desktop
 * connects. Nothing else pops up.
 */
let RemoteDesktopHelp = class RemoteDesktopHelp {
    constructor(app, config, zone, platform) {
        this.app = app;
        this.config = config;
        this.zone = zone;
        this.platform = platform;
        /** A section to show; the open settings page follows it (see settingsPage.ts). */
        this.show$ = new rxjs_1.Subject();
        /** For a settings page not yet made: where to scroll once it is. */
        this.pending = null;
        const style = document.createElement('style');
        style.textContent = TIP_STYLE;
        document.head.appendChild(style);
    }
    /** Opens Tabby's settings at the plugin's page, at `topic` (and a troubleshooting entry). */
    open(topic = 'start', entry) {
        if (topic === 'troubleshooting') {
            const anchor = exports.TROUBLESHOOTING.some(e => e.id === entry) ? `#${entry}` : '';
            this.platform.openExternal(exports.TROUBLESHOOTING_URL + anchor);
            return;
        }
        this.zone.run(() => {
            this.pending = { topic, entry };
            this.openSettings(exports.SETTINGS_TAB_ID);
            this.show$.next({ topic, entry });
        });
    }
    /** Opens Tabby's settings at one of its pages: this plugin's, or Tabby's own ('plugins', 'hotkeys', …). */
    openSettings(page) {
        this.zone.run(() => {
            const tab = this.app.tabs.find(t => t instanceof tabby_settings_1.SettingsTabComponent);
            if (tab) {
                tab.activeTab = page;
                this.app.selectTab(tab);
            }
            else {
                this.app.openNewTabRaw({ type: tabby_settings_1.SettingsTabComponent, inputs: { activeTab: page } });
            }
        });
    }
    /** "What does this mean?" under a message: the entry explaining it, else troubleshooting as a whole. */
    explain(message) {
        this.open('troubleshooting', entryFor(message)?.id);
    }
    /**
     * A note over a terminal pane, for something to read (a toast goes too fast): looks like the plugin's other notes
     * (see fileTransfer.ts), stays until closed, replaced by the next one. `entry`: a troubleshooting entry for Help.
     */
    note(container, text, entry) {
        container.querySelector(':scope > .trd-note')?.remove();
        if (getComputedStyle(container).position === 'static') {
            container.style.position = 'relative';
        }
        const note = document.createElement('div');
        note.className = 'trd-toast trd-note';
        note.innerHTML = `<div class="trd-toast-text"></div>${entry ? '<button class="btn btn-secondary" data-more>Help</button>' : ''}<button class="btn btn-link" data-ok title="Dismiss">×</button>`;
        note.querySelector('.trd-toast-text').textContent = text;
        // Below an SSH tab's toolbar (Reconnect, SFTP…), not over it.
        const toolbar = container.querySelector('terminal-toolbar');
        if (toolbar?.offsetHeight) {
            note.style.top = `${toolbar.offsetTop + toolbar.offsetHeight + 8}px`;
        }
        note.querySelector('[data-ok]').addEventListener('click', () => note.remove());
        note.querySelector('[data-more]')?.addEventListener('click', () => {
            note.remove();
            this.open('troubleshooting', entry);
        });
        container.appendChild(note);
        return note;
    }
    /** The desktop/console hotkey as it reads here, or null when it has none. */
    toggleHotkey() {
        return hotkeyLabel(this.config.store.hotkeys?.[exports.TOGGLE_HOTKEY]);
    }
    /**
     * The first time any desktop connects (and shows): what to know that isn't on screen. Once only, whether read or
     * not; gone after a while, on Got it, or with the desktop. `hasConsole`: false in a remote desktop tab.
     */
    tipOnce(overlay, hasConsole, onDone) {
        const store = this.config.store.remoteDesktop;
        if (!store || store.tipShown) {
            return;
        }
        store.tipShown = true;
        this.config.save();
        const k = (s) => `<kbd>${(0, exports.esc)(s)}</kbd>`;
        const mac = process.platform === 'darwin';
        const hotkey = this.toggleHotkey();
        const parts = [
            hasConsole && hotkey ? `${k(hotkey)} switches back to the console.` : '',
            mac ? `${k('⌃⌘')} with a key is the Windows key with it (${k('⌃⌘R')} for Win+R).` : '',
            'Right-click the tab for Send keys, View only and screenshots.',
        ];
        const tip = document.createElement('div');
        tip.className = 'trd-tip';
        tip.innerHTML = `<div>${parts.filter(Boolean).join(' ')}</div>
            <div class="trd-tip-actions"><button class="btn btn-link" data-more>More tips</button><button class="btn btn-secondary" data-ok>Got it</button></div>`;
        const close = () => {
            clearTimeout(timer);
            tip.remove();
            onDone();
        };
        tip.querySelector('[data-ok]').addEventListener('click', close);
        tip.querySelector('[data-more]').addEventListener('click', () => {
            close();
            this.open('keyboard');
        });
        const timer = setTimeout(() => tip.isConnected && close(), 25000);
        overlay.appendChild(tip);
    }
};
exports.RemoteDesktopHelp = RemoteDesktopHelp;
exports.RemoteDesktopHelp = RemoteDesktopHelp = __decorate([
    (0, core_1.Injectable)({ providedIn: 'root' }),
    __metadata("design:paramtypes", [tabby_core_1.AppService, tabby_core_1.ConfigService, core_1.NgZone, tabby_core_1.PlatformService])
], RemoteDesktopHelp);
