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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@angular/core");
const tabby_core_1 = __importDefault(require("tabby-core"));
const tabby_core_2 = require("tabby-core");
const tabby_settings_1 = require("tabby-settings");
const tabby_terminal_1 = require("tabby-terminal");
const desktop_service_1 = require("./desktop.service");
const desk_1 = require("./desk");
const header_1 = require("./header");
const keyboard_1 = require("./keyboard");
const help_1 = require("./help");
const hostCompat_1 = require("./hostCompat");
const signin_1 = require("./signin");
const rdpFile_1 = require("./rdpFile");
const rdpProfile_1 = require("./rdpProfile");
const settingsPage_1 = require("./settingsPage");
const updates_1 = require("./updates");
const ssh_1 = require("./ssh");
const targets_1 = require("./targets");
const settingsToggle_1 = require("./settingsToggle");
const headerVisibility_1 = require("./headerVisibility");
const ui_1 = require("./ui");
let RemoteDesktopModule = class RemoteDesktopModule {
    constructor(app, hotkeys, desktop, header, targets, keyboard, injector) {
        const compat = injector.get(hostCompat_1.HostCompatibility);
        (0, desktop_service_1.installStyle)();
        header.install();
        injector.get(headerVisibility_1.HeaderVisibility).install();
        // Passwords go to Tabby's Vault while it is enabled (as Tabby's SSH passwords do), else to the system keychain.
        try {
            (0, signin_1.useVault)(injector.get(tabby_core_2.VaultService));
        }
        catch { }
        injector.get(updates_1.UpdateCheck).start();
        keyboard.install();
        // The plugin's hotkeys (see HOTKEYS in help.ts) act on the active tab's desktop.
        const actions = {
            [ui_1.TOGGLE_HOTKEY]: pane => desktop.toggle(pane),
            'remote-desktop-view-only': pane => desktop.setViewOnly(pane, !desktop.isViewOnly(pane)),
            'remote-desktop-screenshot': pane => desktop.saveScreenshot(pane),
            'remote-desktop-ctrl-alt-del': pane => keyboard.send(pane, { label: 'Ctrl+Alt+Del', codes: ['ControlLeft', 'AltLeft', 'Delete'] }),
            'remote-desktop-type-into-all': pane => desktop.setBroadcast(pane, !desktop.isBroadcast(pane)),
            'remote-desktop-paste-to-all': pane => desktop.pasteToAll(pane),
            'remote-desktop-connection-status': () => desktop.updateSettings({ connectionStatus: !desktop.settings().connectionStatus }),
            'remote-desktop-disconnect': pane => desktop.disconnect(pane),
        };
        hotkeys.hotkey$.subscribe((id) => {
            // Tabby fires any key bound under `hotkeys` in the config ('constructor' too): the table's own entries only.
            const action = Object.prototype.hasOwnProperty.call(actions, id) ? actions[id] : undefined;
            const pane = action && (0, targets_1.desktopPaneOf)(app.activeTab);
            if (!action || !pane) {
                return;
            }
            // The switch works without a desktop open (it opens one); the rest act on an open desktop.
            if (id === ui_1.TOGGLE_HOTKEY || desktop.has(pane)) {
                action(pane);
            }
        });
        // Handle for tests and troubleshooting from DevTools.
        const w = window;
        w.__remoteDesktop = { app, desktop, targets, desktopPaneOf: targets_1.desktopPaneOf, injector, compat, execRemote: ssh_1.execRemote, parseRdpFile: rdpFile_1.parseRdpFile, help: injector.get(help_1.RemoteDesktopHelp), updates: injector.get(updates_1.UpdateCheck) };
    }
};
RemoteDesktopModule = __decorate([
    (0, core_1.NgModule)({
        imports: [tabby_core_1.default],
        providers: [
            { provide: hostCompat_1.HostCompatibility, useFactory: hostCompat_1.createHostCompatibility, deps: [tabby_core_2.PlatformService] },
            { provide: tabby_core_2.HotkeyProvider, useClass: ui_1.RemoteDesktopHotkeys, multi: true },
            { provide: tabby_core_2.ConfigProvider, useClass: ui_1.RemoteDesktopConfig, multi: true },
            { provide: tabby_core_2.TabContextMenuItemProvider, useClass: ui_1.RemoteDesktopContextMenu, multi: true },
            { provide: tabby_terminal_1.TerminalDecorator, useClass: ui_1.RemoteDesktopToolbarButton, multi: true },
            { provide: tabby_terminal_1.TerminalDecorator, useClass: desk_1.DeskTriggerDecorator, multi: true },
            // "Remote desktop (RDP)" profiles and their tabs.
            { provide: tabby_core_2.ProfileProvider, useExisting: rdpProfile_1.RDPProfilesService, multi: true },
            { provide: tabby_core_2.TabRecoveryProvider, useClass: rdpProfile_1.RDPTabRecovery, multi: true },
            { provide: tabby_terminal_1.TerminalDecorator, useClass: rdpProfile_1.RDPProfileOpener, multi: true },
            { provide: tabby_core_2.CommandProvider, useClass: rdpProfile_1.RDPCommands, multi: true },
            // Settings › Remote Desktop: settings, getting started, keys, troubleshooting.
            { provide: tabby_settings_1.SettingsTabProvider, useClass: settingsPage_1.RemoteDesktopSettingsTab, multi: true },
        ],
        declarations: [rdpProfile_1.RDPTabComponent, rdpProfile_1.RDPProfileSettingsComponent, settingsPage_1.RemoteDesktopSettingsComponent, settingsToggle_1.SettingsToggleComponent],
    }),
    __metadata("design:paramtypes", [tabby_core_2.AppService, tabby_core_2.HotkeysService, desktop_service_1.RemoteDesktopService, header_1.HeaderControls, targets_1.RemoteTargets, keyboard_1.DesktopKeyboard, core_1.Injector])
], RemoteDesktopModule);
exports.default = RemoteDesktopModule;
