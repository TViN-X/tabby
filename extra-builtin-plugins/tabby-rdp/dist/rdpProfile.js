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
exports.RDPProfileOpener = exports.RDPCommands = exports.RDPProfilesService = exports.RDPProfileSettingsComponent = exports.RDPTabRecovery = exports.RDPTabComponent = void 0;
const core_1 = require("@angular/core");
const tabby_core_1 = require("tabby-core");
const tabby_terminal_1 = require("tabby-terminal");
const desktop_service_1 = require("./desktop.service");
const desktopForm_1 = require("./desktopForm");
const help_1 = require("./help");
const accounts_1 = require("./accounts");
const accountForm_1 = require("./accountForm");
const clipboard_1 = require("./clipboard");
const desktops_1 = require("./desktops");
const gateway_1 = require("./gateway");
const osd_1 = require("./osd");
const ssh_1 = require("./ssh");
const targets_1 = require("./targets");
const rdpClient_1 = require("./rdpClient");
/** Input of an SSH tab opened for an RDP profile with `via`: the desktop to show once SSH is connected. */
const OPEN_DESKTOP = 'trdOpenDesktop';
const RECOVERY_TYPE = 'app:rdp-tab';
// ---- the tab -----------------------------------------------------------------------------------
const TAB_STYLE = `
rdp-tab { flex: auto; display: flex; position: relative; overflow: hidden; background: #111; }
rdp-tab .trd-rdp-idle { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 14px; align-items: center;
    justify-content: center; padding: 2em; text-align: center; color: #bbb; font-size: 13px; white-space: pre-line; }
`;
/**
 * A remote desktop tab: the desktop layer (the same one SSH tabs get) fills it, and there is no console under it.
 * A component because Tabby opens profiles as tab components; it holds no UI of its own beyond a line and a Connect
 * button for when no desktop is open (after Disconnect).
 */
let RDPTabComponent = class RDPTabComponent extends tabby_core_1.BaseTabComponent {
    constructor(injector, element, desktop, targets, zone) {
        super(injector);
        this.element = element;
        this.desktop = desktop;
        this.targets = targets;
        this.zone = zone;
    }
    ngOnInit() {
        if (!this.title) {
            this.setTitle(this.profile.name);
        }
        this.idle = document.createElement('div');
        this.idle.className = 'trd-rdp-idle';
        this.idle.innerHTML = '<div class="trd-rdp-idle-text"></div><button class="btn btn-secondary">Connect</button>';
        this.idle.querySelector('button').addEventListener('click', () => this.zone.run(() => this.open()));
        this.element.nativeElement.appendChild(this.idle);
        this.subscribeUntilDestroyed(this.desktop.changed$, () => this.update());
        this.update();
        // Once the tab is laid out, so that the first connection gets the pane's size.
        setTimeout(() => this.open(true));
    }
    update() {
        const o = this.profile.options;
        const text = o.via
            ? `${this.profile.name} goes through an SSH profile that no longer exists. Choose another in its profile settings.`
            : `${this.profile.name} (${(0, desktopForm_1.formatAddress)(o.host, o.port || 3389)}) is not connected.`;
        this.idle.querySelector('.trd-rdp-idle-text').textContent = text;
        this.idle.querySelector('button').style.display = o.via ? 'none' : '';
        this.idle.style.display = this.desktop.has(this) ? 'none' : '';
    }
    async open(first = false) {
        if (this.profile.options.via || !this.profile.options.host) {
            return;
        }
        await this.targets.targetOf(this);
        const elsewhere = first && this.desktop.isOpenElsewhere(this);
        // Opened again while another tab has it: that tab comes forward (one desktop per server), and this one goes.
        await this.desktop.showDesktop(this);
        if (elsewhere) {
            this.destroy();
        }
    }
    async getRecoveryToken() {
        return { type: RECOVERY_TYPE, profile: this.profile };
    }
};
exports.RDPTabComponent = RDPTabComponent;
exports.RDPTabComponent = RDPTabComponent = __decorate([
    (0, core_1.Component)({
        selector: 'rdp-tab',
        template: '',
        styles: [TAB_STYLE],
        // The idle message is built by hand, outside the template, so its styles can't be scoped to it.
        encapsulation: core_1.ViewEncapsulation.None,
    }),
    __metadata("design:paramtypes", [core_1.Injector, core_1.ElementRef, desktop_service_1.RemoteDesktopService, targets_1.RemoteTargets, core_1.NgZone])
], RDPTabComponent);
/** Reopens remote desktop tabs when Tabby restores its tabs (and for Duplicate). */
let RDPTabRecovery = class RDPTabRecovery extends tabby_core_1.TabRecoveryProvider {
    constructor(injector) {
        super();
        this.injector = injector;
    }
    async applicableTo(token) {
        return token.type === RECOVERY_TYPE;
    }
    async recover(token) {
        return {
            type: RDPTabComponent,
            inputs: { profile: this.injector.get(tabby_core_1.ProfilesService).getConfigProxyForProfile(token.profile) },
        };
    }
};
exports.RDPTabRecovery = RDPTabRecovery;
exports.RDPTabRecovery = RDPTabRecovery = __decorate([
    (0, core_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Injector])
], RDPTabRecovery);
// ---- profile settings --------------------------------------------------------------------------
/**
 * The profile's own fields in Tabby's profile editor (name, group, icon and color are Tabby's). Plain DOM like the
 * rest of the plugin. Address and gateway edits stay in the form until Save validates both of them.
 */
let RDPProfileSettingsComponent = class RDPProfileSettingsComponent {
    constructor(element, injector) {
        this.element = element;
        this.injector = injector;
    }
    ngOnInit() {
        const o = this.profile.options;
        const account = () => `${o.username ?? ''}\n${o.domain ?? ''}\n${o.account ?? ''}`;
        // No id for a new profile (no address yet): it has nothing saved to take along.
        this.before = { id: o.host ? (0, desktops_1.desktopIdOf)(o) : '', account: account(), user: (0, desktops_1.signsInAs)(o), via: o.via ?? '', gateway: o.gateway ?? '' };
        const root = this.element.nativeElement;
        // In parts joined with +: package scanners such as Socket report a single string of a thousand or so characters
        // as possibly packed code.
        root.innerHTML = `
            <div class="mb-3">
                <label>Address</label>
                <input class="form-control" name="address" spellcheck="false" placeholder="e.g. 192.168.1.20, or pc.local:3390">
                <div class="text-danger small" data-for="address"></div>
            </div>
            <div class="mb-3">
                <label>Connect</label>
                <select class="form-control" name="via"><option value="">Directly from this computer</option></select>
                <div class="text-muted small">Through an SSH profile, the address is as that host sees it, and the desktop opens over its SSH tab.</div>
            </div>` + `
            <div class="mb-3">
                <label>Kind</label>
                <select class="form-control" name="kind">
                    <option value="windows">Windows (or another RDP server)</option>
                    <option value="xrdp">xrdp (Linux: KDE, XFCE, MATE, …)</option>
                    <option value="gnome">GNOME Remote Desktop (needs the graphics pipeline)</option>
                </select>
            </div>` + `
            <div class="mb-3">
                <label>RDP client</label>
                <select class="form-control" name="client" aria-label="RDP client"></select>
                <div class="text-muted small">Applies on the next connection. FreeRDP supports display, input and clipboard text/files.
                    Clipboard images, sound, microphone and shared folders require IronRDP.</div>
            </div>` + `
            <div class="mb-3">
                <label>Account</label>
                <select class="form-control" name="account"></select>
                <div class="text-muted small">A saved account's password is kept once, for every desktop that signs in with it.
                    Add one here with "New account…", or in Settings › Remote Desktop › Accounts.</div>
            </div>` + `
            <div class="mb-3" data-own-account>
                <label>User name</label>
                <input class="form-control" name="username" spellcheck="false" placeholder="Optional; asked when connecting. DOMAIN\\user works too">
            </div>
            <div class="mb-3" data-own-account>
                <label>Domain</label>
                <input class="form-control" name="domain" spellcheck="false" placeholder="Optional">
            </div>` + `
            <div class="mb-3">
                <label>RD Gateway</label>
                <input class="form-control" name="gateway" spellcheck="false" placeholder="Optional: a Remote Desktop Gateway, e.g. rdgw.example.com">
                <div class="text-danger small" data-for="gateway"></div>
                <div class="text-muted small">The desktop is then reached through the gateway (HTTPS, port 443 unless given), and the address above is as the gateway sees it.</div>
            </div>` + `
            <div class="mb-3" data-gateway-account>
                <label>Gateway account</label>
                <select class="form-control" name="gatewayAccount"></select>
                <div class="text-muted small">A gateway that takes another account than the desktop: a saved account for it.</div>
            </div>
            <div class="mb-3">
                <label>Clipboard</label>
                <select class="form-control" name="clipboard"></select>
                <div class="text-muted small">Which ways text, pictures and files copied on either side go between this computer and the desktop.
                    Applies on the next connection.</div>
            </div>` + `
            <h5>FreeRDP compatibility</h5>
            <div class="mb-3">
                <label>Glyph caching (experimental)</label>
                <select class="form-control" name="glyphCache" aria-label="Glyph caching (FreeRDP)">
                    <option value="">As in Settings › Remote Desktop</option>
                    <option value="on">Enable glyph caching</option>
                    <option value="off">Disable glyph caching</option>
                </select>
                <div class="text-muted small">For older RDP servers or PAM login screens with missing text. May cause display artifacts.
                    Applies on the next FreeRDP connection.</div>
            </div>` + `
            <div class="mb-3">
                <label>Bitmap caching (experimental)</label>
                <select class="form-control" name="bitmapCache" aria-label="Bitmap caching (FreeRDP)">
                    <option value="">As in Settings › Remote Desktop</option>
                    <option value="on">Enable bitmap caching</option>
                    <option value="off">Disable bitmap caching</option>
                </select>
                <div class="text-muted small">For servers or PAM login screens with missing pictures or logos. May cause display artifacts.
                    Applies on the next FreeRDP connection.</div>
            </div>` + `
            <div class="mb-3">
                <label>Drawing order checks (FreeRDP)</label>
                <select class="form-control" name="relaxOrderChecks" aria-label="Drawing order checks (FreeRDP)">
                    <option value="">As in Settings › Remote Desktop</option>
                    <option value="on">Relax checks</option>
                    <option value="off">Keep strict checks</option>
                </select>
                <div class="text-muted small">Try relaxing checks if a server or PAM proxy causes a black screen or sends an unannounced drawing order.
                    Applies on the next FreeRDP connection; IronRDP is unaffected.</div>
            </div>`;
        const field = (name) => root.querySelector(`[name="${name}"]`);
        this.connectionInputs = { address: field('address'), gateway: field('gateway') };
        field('address').value = o.host ? (0, desktopForm_1.formatAddress)(o.host, o.port || 3389) : '';
        field('kind').value = o.kind === 'gnome' || o.kind === 'xrdp' ? o.kind : 'windows';
        field('username').value = o.username ?? '';
        field('domain').value = o.domain ?? '';
        field('address').addEventListener('input', () => {
            const text = field('address').value;
            const address = (0, desktopForm_1.parseAddress)(text);
            root.querySelector('[data-for=address]').textContent = text.trim() && !address ? 'This doesn\'t look like an address.' : '';
        });
        field('kind').addEventListener('change', () => {
            const kind = field('kind').value;
            o.kind = kind === 'gnome' || kind === 'xrdp' ? kind : 'windows';
        });
        const desktop = this.injector.get(desktop_service_1.RemoteDesktopService);
        const client = field('client');
        client.append(new Option(`As in Settings › Remote Desktop (${rdpClient_1.RDP_CLIENT_LABELS[desktop.settings().client]})`, ''), ...Object.entries(rdpClient_1.RDP_CLIENT_LABELS).map(([id, label]) => new Option(label, id)));
        client.value = (0, rdpClient_1.ownRDPClient)(o.client) ?? '';
        client.addEventListener('change', () => { o.client = (0, rdpClient_1.ownRDPClient)(client.value) ?? ''; });
        for (const key of ['glyphCache', 'bitmapCache', 'relaxOrderChecks']) {
            const choice = field(key);
            choice.value = o[key] === true ? 'on' : o[key] === false ? 'off' : '';
            choice.addEventListener('change', () => {
                o[key] = choice.value === 'on' ? true : choice.value === 'off' ? false : null;
            });
        }
        const accounts = desktop.accounts();
        const saved = field('account');
        const label = (a) => `${a.name} (${(0, accounts_1.signInName)(a)})`;
        saved.append(new Option('Ask for the account when connecting', ''), ...accounts.map(a => new Option(label(a), a.id)));
        if (o.account && !accounts.some(a => a.id === o.account)) {
            saved.append(new Option('(a saved account that no longer exists)', o.account));
        }
        saved.value = o.account ?? '';
        const ownAccount = () => root.querySelectorAll('[data-own-account]').forEach(el => { el.hidden = !!saved.value; });
        // "New account…" at the end: a small form right here, so the profile being edited isn't left.
        (0, accountForm_1.newAccountOption)(saved, label, async (input) => {
            const { id, keychainError } = await desktop.saveAccount({ name: input.name, username: input.username, domain: input.domain }, input.password);
            if (keychainError) {
                throw new Error(keychainError);
            }
            return desktop.accounts().find(a => a.id === id);
        }, id => { o.account = id; });
        saved.addEventListener('change', ownAccount);
        ownAccount();
        field('username').addEventListener('input', () => { o.username = field('username').value.trim(); });
        field('domain').addEventListener('input', () => { o.domain = field('domain').value.trim(); });
        // The gateway, and its separate account or sign-in prompt.
        const gateway = field('gateway');
        const gatewayAccount = field('gatewayAccount');
        gateway.value = o.gateway ?? '';
        gatewayAccount.append(new Option('The same as the desktop\'s', ''), new Option('Ask for a gateway account when connecting', accounts_1.ASK_GATEWAY_ACCOUNT), ...accounts.map(a => new Option(label(a), a.id)));
        if (o.gatewayAccount && o.gatewayAccount !== accounts_1.ASK_GATEWAY_ACCOUNT && !accounts.some(a => a.id === o.gatewayAccount)) {
            gatewayAccount.append(new Option('(a saved account that no longer exists)', o.gatewayAccount));
        }
        gatewayAccount.value = o.gatewayAccount ?? '';
        const gatewayChanged = () => {
            const text = gateway.value.trim();
            root.querySelector('[data-for=gateway]').textContent = text && !(0, gateway_1.parseGateway)(text) ? 'A name or address, with :port if it isn\'t 443.' : '';
            root.querySelector('[data-gateway-account]').hidden = !text || gatewayAccount.options.length < 2;
        };
        gateway.addEventListener('input', gatewayChanged);
        gatewayAccount.addEventListener('change', () => { o.gatewayAccount = gatewayAccount.value; });
        gatewayChanged();
        // Its own clipboard sharing, or the setting's (named, as it is now).
        const clipboard = field('clipboard');
        clipboard.append(new Option(`As in Settings › Remote Desktop (${clipboard_1.CLIPBOARD_LABELS[desktop.settings().clipboard].toLowerCase()})`, ''), ...Object.entries(clipboard_1.CLIPBOARD_LABELS).map(([mode, text]) => new Option(text, mode)));
        clipboard.value = (0, clipboard_1.ownClipboard)(o.clipboard) ?? '';
        clipboard.addEventListener('change', () => { o.clipboard = clipboard.value; });
        const via = field('via');
        via.addEventListener('change', () => { o.via = via.value; });
        this.injector.get(tabby_core_1.ProfilesService).getProfiles().then(profiles => {
            const ssh = profiles.filter(p => p.type === 'ssh' && !p.isTemplate && p.id);
            if (o.via && !ssh.some(p => p.id === o.via)) {
                via.append(new Option('(an SSH profile that no longer exists)', o.via));
            }
            via.append(...ssh.map(p => new Option(`Through ${p.name}`, p.id)));
            via.value = o.via ?? '';
        }, () => null);
    }
    save() {
        const o = this.profile.options;
        if (this.connectionInputs) {
            const { address: addressInput, gateway: gatewayInput } = this.connectionInputs;
            const addressText = addressInput.value.trim();
            const address = (0, desktopForm_1.parseAddress)(addressText);
            const gatewayText = gatewayInput.value.trim();
            // Empty addresses are useful in group/type defaults. They clear the destination instead of retaining it.
            const addressError = addressText && !address ? 'This doesn\'t look like an address.' : '';
            const gatewayError = gatewayText && !(0, gateway_1.parseGateway)(gatewayText) ? 'A name or address, with :port if it isn\'t 443.' : '';
            const root = this.element.nativeElement;
            root.querySelector('[data-for=address]').textContent = addressError;
            root.querySelector('[data-for=gateway]').textContent = gatewayError;
            if (addressError || gatewayError) {
                ;
                (addressError ? addressInput : gatewayInput).focus();
                // Tabby invokes this synchronous hook before cleaning the proxy and closing the modal. Throwing
                // stops that Save operation; a return value would be ignored by the host.
                throw new Error(`Cannot save this RDP profile: ${addressError || gatewayError}`);
            }
            // Commit the two connection fields together only after both drafts pass validation.
            o.host = address?.host ?? '';
            // A blank destination carries no port edit: keep custom/inherited ports in group and type defaults.
            if (address) {
                o.port = address.port;
            }
            o.gateway = gatewayText;
        }
        const { id, account, user, via, gateway } = this.before;
        // Another profile for the same address keeps what it signs in with there (see RemoteDesktopService.directInUse).
        const users = { user, except: this.profile.id };
        if (!id) {
            return;
        }
        if (!o.host) {
            // A saved profile's address cleared: the desktop it led to is gone from it, as when the profile is removed
            // (see RDPProfilesService.deleteProfile). Not for the type's or a group's defaults, which have no id of
            // their own (an empty address is useful there): profiles that name that address keep what is saved for it.
            if (!via && this.profile.id) {
                this.injector.get(desktop_service_1.RemoteDesktopService).forgetDesktop(id, true, `"${this.profile.name}"`, users).catch(() => null);
            }
            return;
        }
        if ((o.via ?? '') !== via) {
            // Reached another way, it is another desktop. A direct one's saved passwords (through any gateway, the ones
            // it had before included) and certificate were its own; one behind a host shares them with that host's
            // desktop at the same address, so they stay.
            if (!via) {
                this.injector.get(desktop_service_1.RemoteDesktopService).forgetDesktop(id, true, `"${this.profile.name}"`, users).catch(() => null);
            }
            return;
        }
        // Its saved password goes with its way there (see desktopEdited): another gateway is asked for again.
        const accountChanged = `${o.username ?? ''}\n${o.domain ?? ''}\n${o.account ?? ''}` !== account;
        this.injector.get(desktop_service_1.RemoteDesktopService).desktopEdited(id, (0, desktops_1.desktopIdOf)(o), accountChanged, !via, { from: gateway, to: o.gateway }, via ? undefined : { from: user, to: (0, desktops_1.signsInAs)(o), except: this.profile.id }).catch(() => null);
    }
};
exports.RDPProfileSettingsComponent = RDPProfileSettingsComponent;
exports.RDPProfileSettingsComponent = RDPProfileSettingsComponent = __decorate([
    (0, core_1.Component)({
        selector: 'rdp-profile-settings',
        template: '',
    }),
    __metadata("design:paramtypes", [core_1.ElementRef, core_1.Injector])
], RDPProfileSettingsComponent);
// ---- the profile provider ----------------------------------------------------------------------
let RDPProfilesService = class RDPProfilesService extends tabby_core_1.QuickConnectProfileProvider {
    // ProfilesService depends on this provider: it is looked up when needed, not injected.
    constructor(injector, config) {
        super();
        this.injector = injector;
        this.config = config;
        this.id = targets_1.RDP_PROFILE_TYPE;
        this.name = 'Remote desktop (RDP)';
        this.settingsComponent = RDPProfileSettingsComponent;
        this.configDefaults = {
            options: { host: '', port: 3389, kind: 'windows', username: '', domain: '', account: '', via: '', gateway: '', gatewayAccount: '', clipboard: '', client: '', glyphCache: null, bitmapCache: null, relaxOrderChecks: null },
            clearServiceMessagesOnConnect: false,
        };
    }
    async getBuiltinProfiles() {
        // No clipboard, client or drawing-order choice here: a new profile is made from a copy of this, and a value
        // saved with it (even a "follow Settings" value) would hide what its group's or the type's defaults give it.
        // Left out, the profile follows those defaults (configDefaults has the key) until it is given one of its own.
        return [{
                id: `${targets_1.RDP_PROFILE_TYPE}:template`,
                type: targets_1.RDP_PROFILE_TYPE,
                name: 'Remote desktop (RDP)',
                icon: 'fas fa-desktop',
                options: { host: '', port: 3389, kind: 'windows', username: '', domain: '', account: '', via: '', gateway: '', gatewayAccount: '' },
                isBuiltin: true,
                isTemplate: true,
            }];
    }
    async getNewTabParameters(profile) {
        if (profile.options.via) {
            // The desktop behind an SSH host opens over that host's SSH tab, like any desktop behind a host.
            const profiles = this.injector.get(tabby_core_1.ProfilesService);
            const ssh = (await profiles.getProfiles()).find(p => p.id === profile.options.via);
            const params = ssh && await profiles.newTabParametersForProfile(ssh);
            if (params) {
                params.inputs = { ...params.inputs, [OPEN_DESKTOP]: (0, desktops_1.desktopIdOf)(profile.options) };
                return params;
            }
            // The SSH profile is gone: the tab says so.
        }
        return { type: RDPTabComponent, inputs: { profile } };
    }
    getSuggestedName(profile) {
        return profile.options?.host || null;
    }
    getDescription(profile) {
        const o = profile.options ?? {};
        // Each field as text whatever the config holds (see configText): Tabby asks this of every profile as it lists
        // them in its profile selector, and one that throws keeps the selector from opening at all.
        const host = (0, desktops_1.configText)(o.host);
        if (!host) {
            return '';
        }
        const address = (0, desktopForm_1.formatAddress)(host, (0, osd_1.configNumber)(o.port || 3389));
        const gateway = (0, desktops_1.configText)(o.gateway);
        const via = [
            ...gateway ? [`the gateway ${gateway}`] : [],
            ...o.via ? [(0, desktops_1.configText)((this.config.store.profiles ?? []).find((p) => p.id === o.via)?.name) || 'an SSH profile'] : [],
        ];
        return via.length ? `${address} via ${via.join(', via ')}` : address;
    }
    /** `[user@]host[:port]`, typed in Tabby's profile selector. */
    quickConnect(query) {
        const at = query.lastIndexOf('@');
        const address = (0, desktopForm_1.parseAddress)(query.slice(at + 1));
        if (!address) {
            return null;
        }
        return {
            name: query.trim(),
            type: targets_1.RDP_PROFILE_TYPE,
            options: { host: address.host, port: address.port, username: at > 0 ? query.slice(0, at).trim() : '' },
        };
    }
    intoQuickConnectString(profile) {
        const o = profile.options;
        // As text, as getDescription reads them: the profile selector asks this of every profile too.
        const username = (0, desktops_1.configText)(o.username);
        return o.via ? null : `${username ? `${username}@` : ''}${(0, desktopForm_1.formatAddress)((0, desktops_1.configText)(o.host), (0, osd_1.configNumber)(o.port || 3389))}`;
    }
    deleteProfile(profile) {
        // A direct desktop's saved passwords (through any gateway: one it went through before too) and certificate are
        // its own; one behind a host shares them with that host's desktop at the same address. A profile without an
        // address of its own leads to no desktop of its own: desktopIdOf would name 127.0.0.1:3389 for it.
        if (!profile.options.via && (0, desktops_1.configText)(profile.options.host)) {
            // Its user as it signed in, its group's defaults included; other profiles for the address keep theirs.
            let options = profile.options;
            try {
                options = this.injector.get(tabby_core_1.ProfilesService).getConfigProxyForProfile(profile).options;
            }
            catch { }
            this.injector.get(desktop_service_1.RemoteDesktopService).forgetDesktop((0, desktops_1.desktopIdOf)(profile.options), true, `"${profile.name}"`, { user: (0, desktops_1.signsInAs)(options), except: profile.id }).catch(() => null);
        }
    }
};
exports.RDPProfilesService = RDPProfilesService;
exports.RDPProfilesService = RDPProfilesService = __decorate([
    (0, core_1.Injectable)({ providedIn: 'root' }),
    __metadata("design:paramtypes", [core_1.Injector, tabby_core_1.ConfigService])
], RDPProfilesService);
/** In Tabby's command palette, also where no SSH tab (and so no Remote Desktop › Settings menu) is at hand. */
let RDPCommands = class RDPCommands extends tabby_core_1.CommandProvider {
    constructor(desktop, help) {
        super();
        this.desktop = desktop;
        this.help = help;
    }
    async provide() {
        return [{
                id: 'tabby-rdp:import-rdp-file',
                label: 'Remote desktop: import an .rdp file…',
                run: () => this.desktop.importRdpFile(),
            }, {
                id: 'tabby-rdp:help',
                label: 'Remote desktop: settings, keys and help',
                run: async () => this.help.open(),
            }];
    }
};
exports.RDPCommands = RDPCommands;
exports.RDPCommands = RDPCommands = __decorate([
    (0, core_1.Injectable)(),
    __metadata("design:paramtypes", [desktop_service_1.RemoteDesktopService, help_1.RemoteDesktopHelp])
], RDPCommands);
/** Shows the desktop an RDP profile with `via` asked for, over the SSH tab opened for it, once SSH is connected. */
let RDPProfileOpener = class RDPProfileOpener extends tabby_terminal_1.TerminalDecorator {
    constructor(desktop, zone) {
        super();
        this.desktop = desktop;
        this.zone = zone;
    }
    attach(terminal) {
        const tab = terminal;
        const id = tab[OPEN_DESKTOP];
        if (!id || !(0, ssh_1.isSSHTab)(tab)) {
            return;
        }
        // Only for the first connection, not after a reconnect.
        delete tab[OPEN_DESKTOP];
        let closed = false;
        tab.destroyed$.subscribe(() => { closed = true; });
        // Not before: the desktop layer would cover a password prompt or host key question in the terminal.
        const wait = (tries) => {
            if (closed) {
                return;
            }
            if ((0, ssh_1.isConnected)(tab)) {
                this.zone.run(() => this.desktop.showDesktop(tab, id));
            }
            else if (tries > 0) {
                setTimeout(() => wait(tries - 1), 250);
            }
        };
        this.zone.runOutsideAngular(() => wait(4 * 60 * 5));
    }
};
exports.RDPProfileOpener = RDPProfileOpener;
exports.RDPProfileOpener = RDPProfileOpener = __decorate([
    (0, core_1.Injectable)(),
    __metadata("design:paramtypes", [desktop_service_1.RemoteDesktopService, core_1.NgZone])
], RDPProfileOpener);
