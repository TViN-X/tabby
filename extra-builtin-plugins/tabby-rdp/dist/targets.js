"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RemoteTargets = exports.SystemSSHTarget = exports.RDP_PROFILE_TYPE = void 0;
exports.isRDPTab = isRDPTab;
exports.desktopPaneOf = desktopPaneOf;
exports.parseSSHCommand = parseSSHCommand;
const core_1 = require("@angular/core");
const child_process_1 = require("child_process");
const net = __importStar(require("net"));
const stream_1 = require("stream");
const tabby_core_1 = require("tabby-core");
const desktops_1 = require("./desktops");
const desktopForm_1 = require("./desktopForm");
const deskScript_1 = require("./deskScript");
const probe_1 = require("./probe");
const signin_1 = require("./signin");
const unshowable_1 = require("./unshowable");
const ssh_1 = require("./ssh");
/** Tabby profile type of remote desktop tabs (see rdpProfile.ts). */
exports.RDP_PROFILE_TYPE = 'rdp';
function isLocalTerminal(tab) {
    const t = tab;
    return t?.profile?.type === 'local' && !!t.element?.nativeElement && typeof t.session?.getChildProcesses === 'function';
}
/** A remote desktop tab (RDP profile, connecting directly): the desktop fills it, there is no terminal under it. */
function isRDPTab(tab) {
    const t = tab;
    return t?.profile?.type === exports.RDP_PROFILE_TYPE && !!t.element?.nativeElement;
}
/** The pane a tab or tab-header action refers to: the pane itself, or a split's focused pane. */
function desktopPaneOf(tab) {
    const pane = tab instanceof tabby_core_1.SplitTabComponent ? tab.getFocusedTab() : tab;
    return (0, ssh_1.isSSHTab)(pane) || isLocalTerminal(pane) || isRDPTab(pane) ? pane : null;
}
// ---- system ssh --------------------------------------------------------------------------------
function run(file, args, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
        (0, child_process_1.execFile)(file, args, { timeout: timeoutMs, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error((stderr || err.message).toString().trim().split('\n').pop()));
            }
            else {
                resolve(stdout.toString());
            }
        });
    });
}
// ssh(1) options that take an argument.
const WITH_ARG = new Set('BbcDEeFIiJLlmOopQRSWw');
// Options worth carrying over to our own connections (identity, config, jump hosts, port, …).
// Everything else (forwards, TTY, background, control-master, verbosity, X11) is dropped.
const KEEP_WITH_ARG = new Set('BbcFIiJlmopS');
const KEEP_FLAG = new Set('46AaCgKkq');
// -o settings that would make our extra connections do something other than a plain exec/-W.
const DROP_O = /^(LocalForward|RemoteForward|DynamicForward|RequestTTY|RemoteCommand|SessionType|ControlMaster|ControlPersist|ForkAfterAuthentication|StdinNull|PermitLocalCommand|LocalCommand|ClearAllForwardings|ExitOnForwardFailure|BatchMode)\b/i;
/** Parses an ssh(1) command line (without the leading `ssh`); null if it has no destination. */
function parseSSHCommand(tokens) {
    const options = [];
    let i = 0;
    for (; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === '--') {
            i++;
            break;
        }
        if (!t.startsWith('-') || t === '-') {
            break;
        }
        for (let j = 1; j < t.length; j++) {
            const flag = t[j];
            if (WITH_ARG.has(flag)) {
                const value = j + 1 < t.length ? t.slice(j + 1) : tokens[++i];
                if (value === undefined) {
                    return null;
                }
                if (KEEP_WITH_ARG.has(flag) && !(flag === 'o' && DROP_O.test(value))) {
                    options.push(`-${flag}`, value);
                }
                break;
            }
            if (KEEP_FLAG.has(flag)) {
                options.push(`-${flag}`);
            }
        }
    }
    const destination = tokens[i];
    return destination ? { options, destination } : null;
}
/**
 * `user@hostname:port` as ssh itself resolves it (config aliases, defaults; see keyFromConfig), and the key the plugin
 * made of the same answer up to 0.5.0 (see RemoteTargets.keyChanged).
 */
async function resolveKey(options, destination) {
    const out = await run('ssh', [...options, '-G', destination]);
    return { key: (0, desktops_1.keyFromConfig)(out, destination), former: (0, desktops_1.legacyKeyFromConfig)(out, destination) };
}
/** A target reached with the system `ssh`, non-interactively (keys/agent/control master only). */
class SystemSSHTarget {
    constructor(key, label, cmd) {
        this.key = key;
        this.label = label;
        this.cmd = cmd;
    }
    args(...extra) {
        return [...this.cmd.options, '-o', 'BatchMode=yes', ...extra, this.cmd.destination];
    }
    async openTcp(host, port) {
        const child = (0, child_process_1.spawn)('ssh', this.args('-o', 'ExitOnForwardFailure=yes', '-W', `${host.includes(':') ? `[${host}]` : host}:${port}`), { stdio: ['pipe', 'pipe', 'pipe'] });
        // Only the end, whose last line says why ssh stopped, as for exec: ssh prints what the server sends while
        // signing in (its banners), for as long as the tunnel lasts, and the server decides how much.
        let stderr = '';
        child.stderr.on('data', d => { stderr = (stderr + d).slice(-4096); });
        // @types/node 26.6.5 omits the documented Node stream-pair overload; the runtime API is unchanged.
        const fromPair = stream_1.Duplex.from;
        const stream = fromPair({ readable: child.stdout, writable: child.stdin });
        stream.on('close', () => child.kill());
        child.on('exit', () => stream.destroy());
        // Fail fast if ssh can't connect (e.g. it would need a password).
        await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('exit', code => reject(new Error(sshFailure(this.label, stderr, code))));
            child.stdout.once('readable', () => resolve());
            setTimeout(resolve, 1500);
        });
        return stream;
    }
    // Each tunnel and command is its own ssh process.
    isOpen() { return true; }
    exec(command, stdin) {
        return new Promise((resolve, reject) => {
            const child = (0, child_process_1.spawn)('ssh', [...this.args('-T'), command], { stdio: ['pipe', 'pipe', 'pipe'] });
            const stdout = new ssh_1.Output();
            let stderr = '';
            // Why ssh was stopped, if it was: what it printed is then no answer.
            let stopped = null;
            const stop = (e) => {
                stopped ??= e;
                child.kill();
            };
            // As much as execRemote takes (see MAX_OUTPUT), and of stderr only the end, whose last line says why.
            child.stdout.on('data', (d) => {
                if (!stdout.add(d)) {
                    stop((0, ssh_1.tooMuchOutput)());
                }
            });
            child.stderr.on('data', d => { stderr = (stderr + d).slice(-4096); });
            const timer = setTimeout(() => stop(new Error('Remote command timed out after 60s')), 60000);
            child.on('error', reject);
            // ssh can exit before it reads stdin, or the command may not use it. Its status and stderr say why:
            // EPIPE on the input pipe must not escape as an uncaught error or replace ssh's own explanation.
            child.stdin.on('error', (e) => {
                if (e.code !== 'EPIPE') {
                    stop(e);
                }
            });
            // All output, and any input pipe error, has arrived only once the process's streams have closed.
            child.on('close', code => {
                clearTimeout(timer);
                if (stopped) {
                    reject(stopped);
                }
                else if (code === 255) {
                    reject(new Error(sshFailure(this.label, stderr, code)));
                }
                else {
                    resolve(stdout.bytes().toString('utf8'));
                }
            });
            child.stdin.end(stdin);
        });
    }
}
exports.SystemSSHTarget = SystemSSHTarget;
function sshFailure(label, stderr, code) {
    // What the host said last (a refused channel's reason, its banner): as much of it as a host's error is shown
    // elsewhere.
    const last = (stderr.trim().split('\n').pop() ?? '').slice(0, 1000);
    if (/permission denied|password|keyboard-interactive/i.test(last)) {
        return `Couldn't open a second SSH connection to ${label} without a password. Use an SSH key or agent (or a ControlMaster), or open the host as a Tabby SSH profile.`;
    }
    return `ssh to ${label} failed${last ? `: ${last}` : ` (exit ${code})`}`;
}
// ---- Tabby SSH tabs ----------------------------------------------------------------------------
class TabbySSHTarget {
    constructor(key, label, tab, hostname) {
        this.key = key;
        this.label = label;
        this.tab = tab;
        this.hostname = hostname;
    }
    openTcp(host, port) { return (0, ssh_1.openTcpStream)(this.tab, host, port); }
    exec(command, stdin) { return (0, ssh_1.execRemote)(this.tab, command, stdin); }
    isOpen() { return (0, ssh_1.isConnected)(this.tab); }
    ping() { return (0, ssh_1.pingRemote)(this.tab); }
    execStream(command) { return (0, ssh_1.execStream)(this.tab, command); }
    get reconnectSSH() {
        return typeof this.tab.reconnect === 'function' ? () => this.tab.reconnect() : undefined;
    }
    get profileId() { return this.tab.profile?.id; }
}
/**
 * Remote script: the user's `ssh` clients in the foreground of a terminal, one `TRD_SSH <n>|<tty>|<args>` line each, the
 * arguments separated by \037 (from /proc where there is one, so that quoted ones stay whole). Each one's terminal gets a
 * probe, `$PROBE-<n>` (see probe.ts), which shows which Tabby pane that terminal is.
 */
const nestedSSHScript = (probe) => `PROBE=${(0, deskScript_1.shq)(probe)}\n` + String.raw `
n=0
for p in $(pgrep -u "$(id -u)" -x ssh 2>/dev/null); do
    set -- $(ps -o tty= -o stat= -p "$p" 2>/dev/null)
    case "$1:$2" in ?*:*+*) ;; *) continue ;; esac
    [ "$1" = "?" ] && continue
    n=$((n + 1))
    if [ -r "/proc/$p/cmdline" ]; then args=$(tr '\000' '\037' < "/proc/$p/cmdline"); else args=$(ps -o args= -p "$p" | tr ' ' '\037'); fi
    printf 'TRD_SSH %s|%s|%s\n' "$n" "$1" "$args"
    printf '\033]7777;probe;%s-%s\007' "$PROBE" "$n" > "/dev/$1" 2>/dev/null || true
done
`;
/**
 * How many `ssh` clients in a pane nestedSSH() reports at most: a terminal runs one in its foreground (a jump host's
 * makes two), and each is a menu item, or a command to run, there.
 */
const MAX_NESTED = 16;
const HOP = '\n__trd_hop ';
/**
 * A command's output through the host's ssh, and how that ssh ended: the line NestedSSHTarget.exec adds at the end,
 * `__trd_hop <exit status> <ssh's last line of errors>`. Found from the end and taken apart by hand, not with a pattern
 * whose parts can take the same characters, which a long last line of the host's making could make cost the square of
 * its length. The error keeps any CR in it (OpenSSH ends its messages with CR LF). Null without that line.
 */
function hopResult(out) {
    const at = out.lastIndexOf(HOP);
    if (at < 0) {
        return null;
    }
    let line = out.slice(at + HOP.length);
    if (line.endsWith('\n')) {
        line = line.slice(0, -1);
    }
    const space = line.indexOf(' ');
    const status = space < 0 ? line : line.slice(0, space);
    if (!/^\d+$/.test(status) || line.includes('\n')) {
        return null;
    }
    return { output: out.slice(0, at), status, error: space < 0 ? '' : line.slice(space + 1) };
}
/**
 * A machine reached from an SSH tab's host with the `ssh` typed there: each command and tunnel runs that host's own
 * ssh, non-interactively (its keys, or a forwarded agent). Like SystemSSHTarget, one hop further.
 */
class NestedSSHTarget {
    constructor(key, label, outer, cmd) {
        this.key = key;
        this.label = label;
        this.outer = outer;
        this.cmd = cmd;
    }
    get via() { return this.outer.label; }
    ssh(...extra) {
        return ['ssh', ...this.cmd.options, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', ...extra, this.cmd.destination].map(deskScript_1.shq).join(' ');
    }
    openTcp(host, port) {
        return this.outer.execStream(`exec ${this.ssh('-o', 'ExitOnForwardFailure=yes', '-W', `${host.includes(':') ? `[${host}]` : host}:${port}`)} 2>/dev/null`);
    }
    async exec(command, stdin) {
        // ssh's exit status and last error line come after the output, so a failed login says why.
        const out = await this.outer.exec(`e=$(mktemp); ${this.ssh('-T')} ${(0, deskScript_1.shq)(command)} 2>"$e"; r=$?; ` +
            `printf '\n__trd_hop %s %s\n' "$r" "$(tail -n 1 "$e")"; rm -f "$e"`, stdin);
        const hop = hopResult(out);
        if (hop?.status === '255') {
            // The host's ssh's words, as long as it likes: as much as a status line shows.
            const why = hop.error.trim().slice(0, 1000);
            throw new Error(/permission denied|password|keyboard-interactive|host key/i.test(why)
                ? `${this.outer.label} couldn't log in to ${this.label} by itself (${why}). The desktop goes through ${this.outer.label}'s own ssh, which needs a key for ${this.label} there, or agent forwarding.`
                : `ssh from ${this.outer.label} to ${this.label} failed${why ? `: ${why}` : ''}`);
        }
        return hop ? hop.output : out;
    }
    isOpen() { return this.outer.isOpen(); }
    ping() { return this.outer.ping(); }
}
// ---- direct connections ------------------------------------------------------------------------
/** A remote desktop tab's RDP server, reached with a plain TCP connection from this computer (LAN, VPN). */
class DirectTarget {
    constructor(label, direct) {
        this.label = label;
        this.direct = direct;
        this.key = desktops_1.DIRECT_KEY;
    }
    openTcp(host, port) {
        return new Promise((resolve, reject) => {
            const socket = net.connect({ host, port });
            const timer = setTimeout(() => socket.destroy(new Error(`${(0, desktopForm_1.formatAddress)(host, port)} did not answer`)), 15000);
            socket.once('connect', () => {
                clearTimeout(timer);
                socket.setNoDelay(true);
                // Notices a dead peer (sleep, a dropped VPN) where the SSH path has the SSH connection's keepalive.
                socket.setKeepAlive(true, 10000);
                resolve(socket);
            });
            socket.once('error', e => {
                clearTimeout(timer);
                reject(e);
            });
        });
    }
    exec() { return Promise.reject(new Error('A direct connection runs no commands')); }
    // Each connection is its own socket; there is nothing to wait for between them.
    isOpen() { return true; }
}
// ---- detection ---------------------------------------------------------------------------------
/**
 * Whether a name a host gave can be shown as it is: none of the characters that could hide part of it or show it in
 * another order without showing themselves (UNSHOWABLE: control and format characters, the other default-ignorable
 * ones such as variation selectors and Hangul fillers, separators, blanks other than the space). The .rdp import
 * refuses the same in the addresses a file names.
 */
function shownAsIs(name) {
    return !unshowable_1.UNSHOWABLE.test(name);
}
/**
 * Works out which remote a pane is logged into. SSH tabs: their profile. Local terminals: an `ssh`
 * process running under the shell. Results are cached so the header can be updated synchronously.
 */
let RemoteTargets = class RemoteTargets {
    constructor(config, profiles) {
        this.config = config;
        this.profiles = profiles;
        this.cache = new WeakMap();
        this.keys = new Map();
    }
    /** Last known target of a pane (undefined: not looked up yet). */
    cached(pane) {
        return this.cache.get(pane)?.target;
    }
    async targetOf(pane) {
        let target = null;
        let pid;
        try {
            if (isRDPTab(pane)) {
                // Made afresh each time (it holds no state), from the profile as saved now, so that an edited profile
                // applies on the next connection.
                const profile = this.savedProfile(pane);
                // No `wake` for a direct one: starting a machine takes an SSH host to do it from. None for a profile that
                // goes through an SSH profile (`via`): its address is as that host sees it, and it opens over that tab.
                const spec = profile.options?.via ? null : (0, desktops_1.specOf)({ ...profile.options, name: profile.name, wake: undefined });
                target = spec && new DirectTarget((0, desktopForm_1.formatAddress)(spec.host, spec.port), spec);
            }
            else if ((0, ssh_1.isSSHTab)(pane)) {
                const o = pane.profile?.options ?? {};
                const known = this.cache.get(pane)?.target;
                // Named as its profile is (Tabby's imports end in "(.ssh/config)"), else by its address.
                const named = (pane.profile?.name ?? '').replace(/\s*\(\.ssh\/config\)$/, '').trim();
                target = known ?? new TabbySSHTarget(await this.key(['-l', o.user ?? '', '-p', String(o.port ?? 22)], o.host ?? ''), named || o.host || 'remote', pane, o.host || undefined);
            }
            else {
                const found = await this.localSSH(pane);
                pid = found?.pid;
                const known = this.cache.get(pane);
                if (found && known?.target && known.pid === found.pid) {
                    target = known.target;
                }
                else if (found) {
                    target = new SystemSSHTarget(await this.key(found.cmd.options, found.cmd.destination), found.cmd.destination, found.cmd);
                }
            }
        }
        catch {
            target = null;
        }
        this.cache.set(pane, { target, pid });
        return target;
    }
    /**
     * A remote desktop tab's profile as saved now, with its type's and group's defaults as Tabby resolves a profile
     * when opening it. Not the tab's own: Tabby's proxy of that keeps the options of when the tab opened (saving the
     * profile editor puts new ones in their place), and a restored tab has a copy. The tab's own where it isn't a saved
     * profile (quick connect).
     */
    savedProfile(pane) {
        const own = pane.profile;
        const saved = own.id ? (this.config.store.profiles ?? []).find((p) => p?.id === own.id && p.type === exports.RDP_PROFILE_TYPE) : null;
        return saved ? { name: saved.name, options: this.profiles.getConfigProxyForProfile(saved).options } : own;
    }
    /**
     * `ssh` clients typed at a prompt in this pane, on its SSH tab's host: only those whose terminal there is this pane's
     * (see probe.ts), since other panes and tabs can be on the same host. Empty elsewhere.
     */
    async nestedSSH(pane) {
        const outer = await this.targetOf(pane);
        if (!(outer instanceof TabbySSHTarget)) {
            return [];
        }
        const probe = `trd${Math.random().toString(36).slice(2, 10)}`;
        const { result: out, ids } = await (0, probe_1.probesIn)(pane, probe, () => outer.exec('sh -s', nestedSSHScript(probe)));
        // One per destination (the host says what its lines are, and can repeat them), MAX_NESTED at most. A destination
        // is shown as the machine's name (in the question which desktop to open, in the sign-in form): one that can't be
        // shown as it is, no ssh a user typed would have, isn't offered.
        const found = [];
        const destinations = new Set();
        for (const line of out.split('\n')) {
            const m = /^TRD_SSH (\d+)\|([^|]*)\|(.*)$/.exec(line.trim());
            const args = m?.[3].split('\x1f').filter(Boolean) ?? [];
            const cmd = /(^|\/)ssh$/.test(args[0] ?? '') ? parseSSHCommand(args.slice(1)) : null;
            if (m && cmd && ids.has(`${probe}-${m[1]}`) && !destinations.has(cmd.destination) && shownAsIs(cmd.destination)) {
                destinations.add(cmd.destination);
                found.push({ cmd, tty: m[2] });
                if (found.length === MAX_NESTED) {
                    break;
                }
            }
        }
        return found;
    }
    /**
     * A target for an `ssh` found by nestedSSH(), going through the pane's SSH connection. Its key is under the pane's
     * (see nestedKey): what the host there says about the machine, `ssh -G` included, is only that host's word.
     */
    async nestedTarget(pane, nested) {
        const outer = await this.targetOf(pane);
        if (!(outer instanceof TabbySSHTarget)) {
            return null;
        }
        const config = await outer.exec(`${['ssh', ...nested.cmd.options, '-G', nested.cmd.destination].map(deskScript_1.shq).join(' ')} 2>/dev/null`, '');
        return new NestedSSHTarget((0, desktops_1.nestedKey)(outer.key, config, nested.cmd.destination), nested.cmd.destination, outer, nested.cmd);
    }
    key(options, destination) {
        const id = JSON.stringify([options, destination]);
        let key = this.keys.get(id);
        if (!key) {
            key = resolveKey(options, destination).then(resolved => {
                this.keyChanged(resolved.former, resolved.key);
                return resolved.key;
            });
            key.catch(() => this.keys.delete(id));
            this.keys.set(id, key);
        }
        return key;
    }
    /**
     * A target whose key reads otherwise than up to 0.5.0: one of its fields has a character keyFromConfig now writes
     * as `%xx` (the `%` of an IPv6 address's zone, a `#` in a user name). It is the same target, resolved here by ssh
     * from this computer's own config, so what was kept under its former key moves to the new one: the certificates
     * remembered for its desktops and their sharpness now, a saved password the first time it is looked for (see
     * renameCredentials). An entry already kept under the new key stays as it is. What else was kept by its key (desk's
     * key, a "from now on" choice of a machine reached through it) stays behind, and is asked about again: neither
     * gives anything away. Nothing moves where the former key could be another target's key now (see isTargetKey):
     * what is kept under it may then be that one's, and this target's desktops ask again instead.
     *
     * Nor do the saved passwords of a former key with a `#` in it (a user name's): a desktop's key splits at its first
     * `#` (see keyParts), so its desktops' passwords there read as no desktop's, and nothing that forgets or moves a
     * desktop's passwords by its address (removing it, a new user name, gateway or address, the gateway passwords 0.5.0
     * kept, see RemoteDesktopService.gatewayPasswords) has touched them. Moved now, a password forgotten that way would
     * come back. That host's desktops ask for their passwords again instead, and those passwords are forgotten (see
     * forgetFormerKey): no key a target has now has a `#` there, so what is kept under that one can only be this
     * target's, and would otherwise stay kept for good, unused.
     */
    keyChanged(from, to) {
        if (from === to || (0, desktops_1.isTargetKey)(from)) {
            return;
        }
        if (!from.includes('#')) {
            (0, signin_1.renameCredentials)(from, to);
        }
        else {
            (0, signin_1.forgetFormerKey)(from);
        }
        const store = this.config.store.remoteDesktop;
        let moved = false;
        // The permission to sign in without NLA with them: it holds for one certificate (see holdWithoutNla), which moves.
        // (None under a former key has one, which it needs: 0.5.0 never saved them, and builds since gave them one only
        // under the new keys. Moved all the same, they count for nothing.)
        for (const list of ['trustedCertificates', 'desktopSharpness', 'withoutNla']) {
            const entries = Array.isArray(store?.[list]) ? store[list] : [];
            const taken = new Set(entries.map(e => e?.desktop));
            const renamed = entries.map(e => {
                const desktop = typeof e?.desktop === 'string' ? (0, desktops_1.rekeyed)(e.desktop, from, to) : null;
                return desktop && !taken.has(desktop) ? { ...e, desktop } : e;
            });
            if (renamed.some((e, i) => e !== entries[i])) {
                store[list] = renamed;
                moved = true;
            }
        }
        if (moved) {
            this.config.save();
        }
    }
    /**
     * The nearest `ssh` client running in the pane: a descendant of the terminal's own process.
     *
     * Found from one `ps` snapshot of the process tree rather than Tabby's child-process list: that list
     * starts from a "true PID" Tabby picks by following the shell's only child a couple of seconds after
     * start, which can be a short-lived helper (prompt/plugin startup) that is gone by the time you type
     * `ssh`, leaving the list empty for good.
     */
    async localSSH(pane) {
        if (process.platform === 'win32') {
            return null;
        }
        const root = await pane.session.pty?.getPID?.().catch(() => undefined);
        if (!root) {
            return null;
        }
        // pid, ppid, full command line (ps loses quoting; ssh arguments rarely need it)
        const children = new Map();
        for (const line of (await run('ps', ['-ax', '-ww', '-o', 'pid=,ppid=,args='])).split('\n')) {
            // Split at whitespace, not matched with a pattern whose parts can take the same spaces: any program here
            // decides what its arguments are, and a long run of spaces in them could take the square of its length.
            const [pid, ppid, ...args] = line.trim().split(/\s+/);
            if (/^\d+$/.test(pid) && /^\d+$/.test(ppid ?? '')) {
                const list = children.get(Number(ppid)) ?? [];
                list.push({ pid: Number(pid), args });
                children.set(Number(ppid), list);
            }
        }
        // Breadth first, so the nearest ssh wins (e.g. the one typed at the prompt, not one it spawned).
        let level = [root];
        for (let depth = 0; depth < 6 && level.length; depth++) {
            const next = [];
            for (const pid of level) {
                for (const child of children.get(pid) ?? []) {
                    if (/(^|\/)ssh$/.test(child.args[0] ?? '')) {
                        const cmd = parseSSHCommand(child.args.slice(1));
                        if (cmd) {
                            return { pid: child.pid, cmd };
                        }
                    }
                    next.push(child.pid);
                }
            }
            level = next;
        }
        return null;
    }
};
exports.RemoteTargets = RemoteTargets;
exports.RemoteTargets = RemoteTargets = __decorate([
    (0, core_1.Injectable)({ providedIn: 'root' }),
    __metadata("design:paramtypes", [tabby_core_1.ConfigService, tabby_core_1.ProfilesService])
], RemoteTargets);
