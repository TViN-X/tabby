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
exports.UpdateCheck = exports.newer = void 0;
exports.installedVersion = installedVersion;
exports.latestVersion = latestVersion;
const fs_1 = require("fs");
const path_1 = require("path");
const core_1 = require("@angular/core");
const rxjs_1 = require("rxjs");
const tabby_core_1 = require("tabby-core");
const help_1 = require("./help");
const targets_1 = require("./targets");
const hostCompat_1 = require("./hostCompat");
const packageChangeDialog_1 = require("./packageChangeDialog");
const releases_1 = require("./releases");
var releases_2 = require("./releases");
Object.defineProperty(exports, "newer", { enumerable: true, get: function () { return releases_2.newer; } });
const DAY = 24 * 60 * 60 * 1000;
// Capture the running package before an installer replaces its files on disk.
const PACKAGE = require('../package.json');
const RUNNING = PACKAGE.version;
function installedVersion() { return RUNNING; }
/** Kept for callers needing only npm's latest version, with the same response bounds. */
async function latestVersion(url = 'https://registry.npmjs.org/tabby-rdp/latest', timeoutMs = 15000, maxBytes = 256 * 1024) {
    return String((await (0, releases_1.registryJSON)(url, timeoutMs, maxBytes))?.version ?? '');
}
function localStore() {
    try {
        return window.localStorage;
    }
    catch {
        return undefined;
    }
}
function hasPreferences(storage) {
    try {
        return typeof JSON.parse(storage?.getItem(releases_1.RELEASE_STATE_KEY) ?? 'null')?.paused === 'boolean';
    }
    catch {
        return false;
    }
}
/** Daily, opt-out update notes; explicit package changes are handled by ReleaseManager. */
let UpdateCheck = class UpdateCheck extends releases_1.ReleaseManager {
    constructor(config, app, help, platform, zone, compat) {
        const storage = localStore();
        const migratePreferences = !hasPreferences(storage);
        const dialog = new packageChangeDialog_1.PackageChangeDialog();
        super({ running: RUNNING, policy: PACKAGE.tabbyRdp, tabby: compat.info.version ?? '', node: process.versions.node,
            os: process.platform, cpu: process.arch, storage, fetchCatalog: releases_1.publishedVersions,
            withLock: async (run) => {
                if (!navigator.locks) {
                    throw new Error('This Tabby cannot coordinate version changes between windows. Use Tabby Plugins.');
                }
                await navigator.locks.request('tabby-rdp.package-change', run);
            },
            diskVersion: () => {
                try {
                    return JSON.parse((0, fs_1.readFileSync)((0, path_1.join)(__dirname, '..', 'package.json'), 'utf8')).version;
                }
                catch (error) {
                    if (error.code === 'ENOENT') {
                        return null;
                    }
                    throw error;
                }
            },
            install: (name, version) => platform.installPlugin(name, version), uninstall: name => platform.uninstallPlugin(name),
            confirm: (message, detail, action) => dialog.confirm(message, detail, action),
            progress: state => dialog.update(state), }, !config.store || config.store.remoteDesktop?.checkUpdates === false);
        this.config = config;
        this.app = app;
        this.help = help;
        this.platform = platform;
        this.zone = zone;
        // Tabby can construct providers before ConfigService has loaded its store.
        // Keep checks paused until ready, and migrate the old switch only without a saved local preference.
        if (migratePreferences) {
            const migrate = () => { void this.setPaused(config.store?.remoteDesktop?.checkUpdates === false); };
            if (config.store) {
                migrate();
            }
            else {
                config.ready$.pipe((0, rxjs_1.take)(1)).subscribe(migrate);
            }
        }
        window.addEventListener('storage', event => {
            if (event.key === releases_1.RELEASE_STATE_KEY) {
                this.zone.run(() => this.syncFromStorage());
            }
        });
    }
    start() {
        this.zone.runOutsideAngular(() => {
            setTimeout(() => this.check().catch(() => null), 20000);
            this.timer = setInterval(() => this.check().catch(() => null), DAY);
        });
    }
    async check() {
        if (this.state.paused) {
            return null;
        }
        await this.refreshCatalog();
        this.zone.run(() => {
            if (this.available) {
                this.noteOnce(this.available);
            }
        });
        return this.available;
    }
    /** Opening Updates loads published versions even when ordinary prompts are paused. */
    refresh() { void this.refreshCatalog(); }
    upgrade() { this.help.open('updates'); }
    whatsNew(version = this.available ?? this.running) {
        if ((0, releases_1.releaseVersion)(version)) {
            this.platform.openExternal(`${releases_1.RELEASES}/tag/v${version}`);
        }
    }
    /** A note over the active pane, once per version (then the menus and the settings page keep saying it). */
    noteOnce(version) {
        const store = this.config.store.remoteDesktop;
        if (!store || store.updateNoted === version) {
            return;
        }
        const pane = (0, targets_1.desktopPaneOf)(this.app.activeTab);
        if (!pane) {
            return; // shown the next time a pane is active and this runs
        }
        store.updateNoted = version;
        this.config.save();
        const note = this.help.note(pane.element.nativeElement, `tabby-rdp ${version} is available (you have ${installedVersion()}).`);
        const button = document.createElement('button');
        button.className = 'btn btn-secondary';
        button.textContent = 'Upgrade';
        button.addEventListener('click', () => {
            note.remove();
            this.upgrade();
        });
        note.insertBefore(button, note.querySelector('[data-ok]'));
    }
};
exports.UpdateCheck = UpdateCheck;
exports.UpdateCheck = UpdateCheck = __decorate([
    (0, core_1.Injectable)({ providedIn: 'root' }),
    __metadata("design:paramtypes", [tabby_core_1.ConfigService, tabby_core_1.AppService, help_1.RemoteDesktopHelp, tabby_core_1.PlatformService, core_1.NgZone, hostCompat_1.HostCompatibility])
], UpdateCheck);
