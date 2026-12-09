"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAddress = parseAddress;
exports.formatAddress = formatAddress;
exports.askDesktop = askDesktop;
const accounts_1 = require("./accounts");
const accountForm_1 = require("./accountForm");
const clipboard_1 = require("./clipboard");
const desktops_1 = require("./desktops");
const gateway_1 = require("./gateway");
const osd_1 = require("./osd");
const wake_1 = require("./wake");
const hostCompat_1 = require("./hostCompat");
const rdpClient_1 = require("./rdpClient");
/** host:port, [v6]:port, or a bare host (RDP's 3389); null if it doesn't look like an address. */
function parseAddress(text) {
    // No '#' in a host: session and trust keys are split on it (see keyParts).
    const m = /^\[([^\]#]+)\](?::(\d+))?$|^([^:\s#]+)(?::(\d+))?$/.exec(text.trim());
    const host = m?.[1] ?? m?.[3];
    const port = Number(m?.[2] ?? m?.[4] ?? 3389);
    return host && Number.isInteger(port) && port >= 1 && port <= 65535 ? { host, port } : null;
}
/** The address as the form shows it. */
function formatAddress(host, port) {
    return `${host.includes(':') ? `[${host}]` : host}:${port}`;
}
/** An entry's `wake` as the form's field shows it: the VM's name, or the MAC address. */
function wakeTextOf(entry) {
    return (0, desktops_1.configText)(entry.wake?.vm) || (0, desktops_1.configText)(entry.wake?.mac);
}
/**
 * "Add a desktop behind <host>" and "Edit": a form over the pane (plain DOM, like the sign-in form; uses its styles).
 * While it shows, the terminal can't take focus, and focus that leaves the form comes back to it.
 * Resolves with the `remoteDesktop.desktops` entry, or null when cancelled.
 */
function askDesktop(pane, options) {
    const overlay = document.createElement('div');
    overlay.className = 'trd-overlay trd-form-overlay';
    // In parts joined with +: package scanners such as Socket report a single string of a thousand or so characters as
    // possibly packed code.
    overlay.innerHTML = `
        <div class="trd-form-dragbar"></div>
        <div class="trd-signin">
            <form autocomplete="off">
                <div class="trd-signin-title"></div>
                <div class="trd-signin-error"></div>
                <input class="form-control" name="name" placeholder="A name of your choice, e.g. Windows VM" spellcheck="false">
                <input class="form-control" name="via" list="trd-via-hosts" placeholder="The SSH host it is behind: a profile's name, or its hostname" spellcheck="false">
                <datalist id="trd-via-hosts"></datalist>
                <input class="form-control" name="address" placeholder="Address as seen from the host, e.g. 127.0.0.1:3389" spellcheck="false">` + `
                <select class="form-control" name="kind">
                    <option value="windows">Windows (or another RDP server)</option>
                    <option value="xrdp">xrdp (Linux: KDE, XFCE, MATE, …)</option>
                    <option value="gnome">GNOME Remote Desktop (needs the graphics pipeline)</option>
                </select>
                <select class="form-control" name="client" aria-label="RDP client" title="RDP client. Applies on the next connection."></select>
                <div class="text-muted small">FreeRDP supports display, input and clipboard text/files. Clipboard images, sound, microphone and shared folders require IronRDP.</div>` + `
                <select class="form-control" name="account" title="Saved accounts are added in Settings › Remote Desktop › Accounts"></select>
                <input class="form-control" name="username" placeholder="User name (optional; asked when connecting)" spellcheck="false">
                <input class="form-control" name="domain" placeholder="Domain (optional)" spellcheck="false">` + `
                <input class="form-control" name="gateway" placeholder="RD Gateway (optional), as seen from the host, e.g. rdgw.example.com" title="A Remote Desktop Gateway to reach the desktop through (HTTPS, port 443 unless given); the address above is then as the gateway sees it" spellcheck="false">
                <select class="form-control" name="gatewayAccount" title="A gateway that takes another account than the desktop: a saved account for it"></select>` + `
                <input class="form-control" name="wake" placeholder="Start it when off (optional): libvirt VM name, or MAC address" title="A libvirt VM on the host, started with virsh; or a MAC address to wake over the network from the host" spellcheck="false">
                <select class="form-control" name="clipboard" title="Which ways text, pictures and files copied on either side go between this computer and the desktop. Applies on the next connection"></select>
                <h5>FreeRDP compatibility</h5>
                <select class="form-control" name="glyphCache" aria-label="Glyph caching (FreeRDP)" title="Experimental glyph caching for older RDP servers or PAM login screens with missing text. May cause display artifacts; applies on reconnect.">
                    <option value="">Glyph caching: as in Settings</option>
                    <option value="on">Enable glyph caching (experimental)</option>
                    <option value="off">Disable glyph caching</option>
                </select>` + `
                <select class="form-control" name="bitmapCache" aria-label="Bitmap caching (FreeRDP)" title="Experimental bitmap caching for servers or PAM login screens with missing pictures or logos. May cause display artifacts; applies on reconnect.">
                    <option value="">Bitmap caching: as in Settings</option>
                    <option value="on">Enable bitmap caching (experimental)</option>
                    <option value="off">Disable bitmap caching</option>
                </select>` + `
                <select class="form-control" name="relaxOrderChecks" aria-label="Relax drawing order checks (FreeRDP)" title="For a black screen or unannounced drawing order from a server or PAM proxy. Applies on the next FreeRDP connection.">
                    <option value="">Drawing order checks: as in Settings</option>
                    <option value="on">Relax drawing order checks (FreeRDP)</option>
                    <option value="off">Keep strict drawing order checks</option>
                </select>` + `
                <div class="trd-signin-buttons">
                    <button type="button" class="btn btn-secondary" name="cancel">Cancel</button>
                    <button type="submit" class="btn btn-primary"></button>
                </div>
            </form>
        </div>`;
    const form = overlay.querySelector('form');
    const field = (name) => form.querySelector(`[name="${name}"]`);
    form.querySelector('.trd-signin-title').textContent = options.title;
    form.querySelector('button[type=submit]').textContent = options.action;
    const error = form.querySelector('.trd-signin-error');
    const initial = options.entry;
    // Each field as text whatever the entry holds (see configText): a field makes text of what it is given, and a value
    // that can't be made text (a hand edit's, config sync's) would keep the form from opening, and the entry from being
    // put right here.
    field('name').value = (0, desktops_1.configText)(initial.name);
    const via = field('via');
    via.value = (0, desktops_1.configText)(initial.via);
    via.hidden = !options.hosts;
    form.querySelector('datalist').append(...(options.hosts ?? []).map(h => new Option(h)));
    field('address').value = formatAddress((0, desktops_1.configText)(initial.host ?? '127.0.0.1'), (0, osd_1.configNumber)(initial.port ?? 3389));
    field('kind').value = initial.kind === 'gnome' || initial.kind === 'xrdp' ? initial.kind : 'windows';
    const client = field('client');
    client.append(new Option('RDP client: as in Settings', ''), ...Object.entries(rdpClient_1.RDP_CLIENT_LABELS).map(([id, label]) => new Option(label, id)));
    client.value = (0, rdpClient_1.ownRDPClient)(initial.client) ?? '';
    for (const key of ['glyphCache', 'bitmapCache', 'relaxOrderChecks']) {
        field(key).value = initial[key] === true ? 'on' : initial[key] === false ? 'off' : '';
    }
    // A VM saved from the host's list is xrdp on the host's word (see xrdpFromHost), which is a choice of its own here:
    // kept as long as it is chosen, so that the desktop still asks before signing in without NLA. Any kind picked is
    // the user's, xrdp included.
    if ((0, desktops_1.xrdpFromHost)(initial)) {
        const kind = field('kind');
        kind.prepend(new Option(`xrdp, as ${(0, desktops_1.configText)(initial.via) || 'the host'} reported (asks before signing in without NLA)`, ''));
        kind.value = '';
    }
    field('username').value = (0, desktops_1.configText)(initial.username);
    field('domain').value = (0, desktops_1.configText)(initial.domain);
    field('wake').value = wakeTextOf(initial);
    // A saved account in place of a user name and domain of its own. Without any saved, the choice isn't shown.
    const account = field('account');
    const accounts = options.accounts ?? [];
    account.append(new Option('Ask for the account when connecting', ''), ...accounts.map(a => new Option(`Sign in with ${a.name} (${(0, accounts_1.signInName)(a)})`, a.id)));
    const initialAccount = (0, desktops_1.configText)(initial.account);
    if (initialAccount && !accounts.some(a => a.id === initialAccount)) {
        account.append(new Option('(a saved account that no longer exists)', initialAccount));
    }
    account.value = initialAccount;
    const ownAccount = () => {
        field('username').hidden = field('domain').hidden = !!account.value && account.value !== '__new__';
    };
    account.addEventListener('change', ownAccount);
    if (options.addAccount) {
        (0, accountForm_1.newAccountOption)(account, a => `Sign in with ${a.name} (${(0, accounts_1.signInName)(a)})`, options.addAccount, () => null);
    }
    else {
        account.hidden = account.options.length < 2;
    }
    ownAccount();
    // The gateway's own account, including a separate prompt when no saved account is chosen.
    const gateway = field('gateway');
    const gatewayAccount = field('gatewayAccount');
    gateway.value = (0, desktops_1.configText)(initial.gateway);
    gatewayAccount.append(new Option('Gateway account: the same as the desktop\'s', ''), new Option('Gateway account: ask when connecting', accounts_1.ASK_GATEWAY_ACCOUNT), ...accounts.map(a => new Option(`Gateway account: ${a.name} (${(0, accounts_1.signInName)(a)})`, a.id)));
    const initialGatewayAccount = (0, desktops_1.configText)(initial.gatewayAccount);
    if (initialGatewayAccount && initialGatewayAccount !== accounts_1.ASK_GATEWAY_ACCOUNT && !accounts.some(a => a.id === initialGatewayAccount)) {
        gatewayAccount.append(new Option('(a saved account that no longer exists)', initialGatewayAccount));
    }
    gatewayAccount.value = initialGatewayAccount;
    const gatewayChanged = () => {
        gatewayAccount.hidden = !gateway.value.trim() || gatewayAccount.options.length < 2;
    };
    gateway.addEventListener('input', gatewayChanged);
    gatewayChanged();
    // Its own clipboard sharing, or the setting's (named, as it is now).
    const clipboard = field('clipboard');
    const lower = (mode) => clipboard_1.CLIPBOARD_LABELS[mode].toLowerCase();
    clipboard.append(new Option(`Clipboard: as in Settings (${lower(options.clipboard)})`, ''), ...Object.keys(clipboard_1.CLIPBOARD_LABELS).map(mode => new Option(`Clipboard: ${lower(mode)}`, mode)));
    clipboard.value = (0, clipboard_1.ownClipboard)(initial.clipboard) ?? '';
    if (getComputedStyle(pane).position === 'static') {
        pane.style.position = 'relative';
    }
    pane.appendChild(overlay);
    // Same as a desktop layer: the terminal underneath can't take the keyboard while the form shows.
    const inputs = (0, hostCompat_1.terminalInputs)(pane).filter(t => !t.disabled);
    inputs.forEach(t => { t.disabled = true; });
    const focusForm = () => {
        if (!form.contains(document.activeElement)) {
            field('name').focus();
        }
    };
    const reclaim = (event) => {
        if (!overlay.contains(event.target)) {
            setTimeout(focusForm);
        }
    };
    pane.addEventListener('focusin', reclaim, true);
    setTimeout(focusForm);
    return new Promise(resolve => {
        const done = (result) => {
            pane.removeEventListener('focusin', reclaim, true);
            inputs.forEach(t => { t.disabled = false; });
            overlay.remove();
            resolve(result);
        };
        form.addEventListener('submit', event => {
            event.preventDefault();
            const name = field('name').value.trim();
            const address = parseAddress(field('address').value);
            if (!name) {
                error.textContent = 'Give it a name.';
                field('name').focus();
                return;
            }
            if (!address) {
                error.textContent = 'The address should look like 127.0.0.1:3389 or vm.local:3389.';
                field('address').focus();
                return;
            }
            const gatewayText = gateway.value.trim();
            if (gatewayText && !(0, gateway_1.parseGateway)(gatewayText)) {
                error.textContent = 'The gateway should be a name or address, with :port if it isn\'t 443.';
                gateway.focus();
                return;
            }
            if (options.hosts && !via.value.trim()) {
                error.textContent = 'Which SSH host is it behind?';
                via.focus();
                return;
            }
            const username = field('username').value.trim();
            const domain = field('domain').value.trim();
            const kind = field('kind').value;
            // '': the kind the host reported, still its word (see above).
            const picked = kind !== '';
            const wakeText = field('wake').value.trim();
            // An unchanged wake keeps what the field doesn't show (a Wake-on-LAN broadcast address and port).
            const wake = wakeText && wakeText === wakeTextOf(initial) ? initial.wake : (0, wake_1.wakeFromText)(wakeText);
            // Other keys of an edited entry (hand-written ones) are kept.
            const entry = {
                ...initial,
                ...options.hosts ? { via: via.value.trim() } : {},
                name,
                host: address.host,
                port: address.port,
                kind: !picked ? initial.kind : kind === 'gnome' || kind === 'xrdp' ? kind : 'windows',
                username: username || undefined,
                domain: domain || undefined,
                account: account.value && account.value !== '__new__' ? account.value : undefined,
                wake,
                gateway: gatewayText || undefined,
                gatewayAccount: gatewayText && gatewayAccount.value || undefined,
                clipboard: clipboard.value || undefined,
                client: (0, rdpClient_1.ownRDPClient)(client.value),
                glyphCache: field('glyphCache').value === 'on' ? true
                    : field('glyphCache').value === 'off' ? false : undefined,
                bitmapCache: field('bitmapCache').value === 'on' ? true
                    : field('bitmapCache').value === 'off' ? false : undefined,
                relaxOrderChecks: field('relaxOrderChecks').value === 'on' ? true
                    : field('relaxOrderChecks').value === 'off' ? false : undefined,
            };
            for (const key of ['username', 'domain', 'account', 'wake', 'gateway', 'gatewayAccount', 'clipboard', 'client', 'glyphCache', 'bitmapCache', 'relaxOrderChecks']) {
                if (entry[key] === undefined) {
                    delete entry[key];
                }
            }
            // A kind left as the host reported it stays marked so; one picked is the user's, and is marked so only where
            // the entry would otherwise be taken for a VM saved before the mark existed (see xrdpFromHost).
            delete entry.kindFromHost;
            if (!picked) {
                entry.kindFromHost = true;
            }
            else if ((0, desktops_1.xrdpFromHost)(entry)) {
                entry.kindFromHost = false;
            }
            const refused = options.check?.(entry);
            if (refused) {
                error.textContent = refused;
                field('address').focus();
                return;
            }
            done(entry);
        });
        field('cancel').addEventListener('click', () => done(null));
        form.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                done(null);
            }
        });
    });
}
