"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FreeRDPProcess = exports.FreeRDPError = exports.FreeRDPFrames = void 0;
exports.freeRDPAuthorities = freeRDPAuthorities;
exports.helperEnvironment = helperEnvironment;
exports.freeRDPPackage = freeRDPPackage;
exports.helperPath = helperPath;
exports.nativeHelperPath = nativeHelperPath;
exports.requireFreeRDP = requireFreeRDP;
exports.hasFreeRDP = hasFreeRDP;
exports.helperStopped = helperStopped;
exports.ipcFrame = ipcFrame;
exports.numbers = numbers;
exports.freeRDPStart = freeRDPStart;
exports.freeRDPRelay = freeRDPRelay;
exports.decodeNativeFrame = decodeNativeFrame;
const child_process_1 = require("child_process");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const net_1 = require("net");
const path_1 = require("path");
const tls_1 = require("tls");
const timers_1 = require("timers");
const byteQueue_1 = require("./byteQueue");
const authorities_1 = require("./authorities");
const freerdpWasm_1 = require("./freerdpWasm");
const MAX_FRAME = 1024 * 1024;
const MAX_FILE_FRAME = 16 * 1024 * 1024 + 12;
const frameLimit = (type) => type === 's' ? MAX_FILE_FRAME : ['f', 'o'].includes(type) ? 8 + 10000 * 592 : MAX_FRAME;
const MAX_AUTHORITIES = 16 * 1024 * 1024;
function freeRDPAuthorities(authorities) {
    const text = authorities.join('\n');
    if (Buffer.byteLength(text) > MAX_AUTHORITIES) {
        throw new Error('FreeRDP certificate authority store exceeds 16 MiB');
    }
    return Buffer.from(text);
}
function helperEnvironment() {
    // The helper needs OS paths/locale, not the parent app's API keys or the test runner's passwords.
    // WLOG_*: the native development helper's FreeRDP logging (WASM does not export it), for a diagnosis (see tools/pdu-trace/README.md): the helper keeps its log off
    // unless these ask for a channel's log into a file (WLOG_APPENDER=FILE); its console stays the IPC's.
    const keys = ['PATH', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR',
        'LANG', 'LC_ALL', 'TZ', 'OPENSSL_CONF', 'WLOG_FILTER', 'WLOG_APPENDER', 'WLOG_FILEAPPENDER_OUTPUT_FILE_PATH',
        'WLOG_FILEAPPENDER_OUTPUT_FILE_NAME', 'WLOG_PREFIX'];
    return { ...Object.fromEntries(keys.filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]])),
        OPENSSL_MODULES: (0, path_1.dirname)(nativeHelperPath()) };
}
/** The npm package with the FreeRDP helper for a platform (scripts/package-metadata.mjs names it the same). */
function freeRDPPackage(platform = `${process.platform}-${process.arch}`) {
    return `@tabby-rdp/freerdp-${platform}`;
}
/**
 * Where the helper is: `own`, a build of one's own in native/bin (npm run build:freerdp, in a checkout), or else in the
 * platform's package, which npm installs beside the published plugin as one of its optional dependencies (a checkout
 * has none). `resolve` finds a package's file as require.resolve does. `own` when neither has it.
 */
function helperPath(platform, own, resolve) {
    if ((0, fs_1.existsSync)(own)) {
        return own;
    }
    try {
        return (0, path_1.join)((0, path_1.dirname)(resolve(`${freeRDPPackage(platform)}/package.json`)), (0, path_1.basename)(own));
    }
    catch {
        return own;
    }
}
function nativeHelperPath() {
    const platform = `${process.platform}-${process.arch}`;
    return helperPath(platform, (0, path_1.join)(__dirname, '..', 'native', 'bin', platform, `tabby-freerdp${process.platform === 'win32' ? '.exe' : ''}`), require.resolve);
}
function requireFreeRDP() {
    if (!hasFreeRDP()) {
        const platform = `${process.platform}-${process.arch}`;
        const metadata = require('../package.json').tabbyRdp;
        if (metadata?.packageFormat === 6) {
            throw new Error(`The native FreeRDP comparison build for ${platform} is missing. Build it with npm run build:freerdp; the packaged client uses WebAssembly.`);
        }
        const platforms = metadata?.freerdpPlatforms;
        throw new Error(Array.isArray(platforms) && platforms.includes(platform)
            ? `FreeRDP's helper for ${platform} is not installed. npm installs it with the plugin, as ${freeRDPPackage(platform)}: reinstall tabby-rdp, or choose IronRDP in this desktop's settings.`
            : `FreeRDP is not available for ${platform}. Choose IronRDP in this desktop's settings.`);
    }
}
function hasFreeRDP() { return (0, fs_1.existsSync)(nativeHelperPath()); }
function helperStopped(code, signal, platform = process.platform) {
    if (platform === 'win32' && code !== null && (code >>> 0) === 0xc0000135) {
        return new Error('FreeRDP could not load a required Windows DLL. Install the Microsoft Visual C++ 2015–2022 Redistributable for this computer’s architecture, then restart Tabby. See the plugin’s compatibility guide.');
    }
    return new Error(`The FreeRDP helper stopped (${signal ?? code ?? 'unknown'})`);
}
function ipcFrame(type, payload = Buffer.alloc(0)) {
    if (type.length !== 1 || payload.length > frameLimit(type)) {
        throw new Error('Invalid FreeRDP IPC message');
    }
    const header = Buffer.alloc(5);
    header[0] = type.charCodeAt(0);
    header.writeUInt32BE(payload.length, 1);
    return Buffer.concat([header, payload]);
}
/** A frame is bounded before allocating its body, including when a pipe splits the header byte by byte. */
class FreeRDPFrames {
    constructor() {
        this.queue = new byteQueue_1.ByteQueue();
    }
    push(chunk, receive) {
        this.queue.push(chunk);
        while (this.queue.length >= 5) {
            const header = this.queue.peek(5);
            const length = header.readUInt32BE(1);
            if (length > frameLimit(String.fromCharCode(header[0]))) {
                throw new Error('FreeRDP sent an oversized IPC message');
            }
            if (this.queue.length < length + 5) {
                return;
            }
            const type = String.fromCharCode(header[0]);
            this.queue.take(5);
            receive(type, this.queue.take(length));
        }
    }
}
exports.FreeRDPFrames = FreeRDPFrames;
function numbers(...values) {
    const out = Buffer.alloc(values.length * 4);
    values.forEach((v, i) => out.writeUInt32BE(v >>> 0, i * 4));
    return out;
}
/** The native helper's IPC 8 start message: six strings followed by nine uint32 fields, the last the clipboard's ways. */
function freeRDPStart(options, relay) {
    const strings = [options.host, options.username, options.password, options.domain, '', relay.token];
    const fields = strings.map(value => {
        if (value.includes('\0')) {
            throw new Error('FreeRDP settings cannot contain a null character');
        }
        const text = Buffer.from(value);
        return Buffer.concat([numbers(text.length), text]);
    });
    return Buffer.concat([...fields, numbers(relay.port, options.width, options.height, +options.pipeline, +!!options.autologon, +!!options.relaxOrderChecks, +!!options.glyphCache, +!!options.bitmapCache, (options.clipboard?.toRemote ? 1 : 0) | (options.clipboard?.fromRemote ? 2 : 0))]);
}
/** Only a process holding the per-attempt token can open the SSH channel or gateway connection. */
async function freeRDPRelay(open) {
    const token = (0, crypto_1.randomBytes)(32).toString('hex');
    const expected = Buffer.from(token);
    const pending = new AbortController();
    const sockets = new Set();
    const stats = { bytesIn: 0, bytesOut: 0 };
    let failure;
    let active;
    const server = (0, net_1.createServer)(socket => {
        sockets.add(socket);
        socket.once('error', () => socket.destroy());
        socket.once('close', () => sockets.delete(socket));
        const timer = setTimeout(() => socket.destroy(), 3000);
        socket.once('close', () => clearTimeout(timer));
        let received = Buffer.alloc(0);
        const authenticate = (chunk) => {
            const need = 64 - received.length;
            received = Buffer.concat([received, chunk.subarray(0, need)]);
            if (received.length !== 64) {
                return;
            }
            socket.pause();
            socket.removeListener('data', authenticate);
            clearTimeout(timer);
            if (!(0, crypto_1.timingSafeEqual)(received, expected) || active && !active.destroyed || pending.signal.aborted) {
                socket.destroy();
                return;
            }
            active = socket;
            const rest = chunk.subarray(need);
            open(pending.signal).then(remote => {
                if (socket.destroyed || pending.signal.aborted) {
                    remote.destroy();
                    return;
                }
                failure = undefined;
                sockets.add(remote);
                remote.on('error', error => {
                    if (!pending.signal.aborted) {
                        failure = error;
                    }
                    socket.destroy();
                });
                remote.once('close', () => { sockets.delete(remote); socket.destroy(); });
                socket.once('close', () => remote.destroy());
                remote.on('data', data => { stats.bytesIn += data.length; });
                socket.on('data', data => { stats.bytesOut += data.length; });
                if (rest.length) {
                    socket.unshift(rest);
                }
                remote.pipe(socket).pipe(remote);
                socket.resume();
            }, error => { failure = error instanceof Error ? error : new Error('Could not open the RDP transport'); socket.destroy(); });
        };
        socket.on('data', authenticate);
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => { server.removeListener('error', reject); resolve(); });
    });
    // A late accept/listen error ends only this connection attempt.
    server.on('error', () => { pending.abort(); for (const socket of sockets) {
        socket.destroy();
    } });
    return {
        port: server.address().port, token, stats,
        get failure() { return failure; },
        close: () => { pending.abort(); server.close(); for (const socket of sockets) {
            socket.destroy();
        } },
    };
}
function decodeNativeFrame(data) {
    if (data.length < 24) {
        throw new Error('FreeRDP sent an incomplete display update');
    }
    const [x, y, width, height, screenWidth, screenHeight] = Array.from({ length: 6 }, (_, i) => data.readUInt32BE(i * 4));
    if (!width || !height || width > 256 || height > 256 || screenWidth < 200 || screenWidth > 7680 || screenHeight < 200 || screenHeight > 4320 ||
        x + width > screenWidth || y + height > screenHeight || data.length !== 24 + width * height * 4) {
        throw new Error('FreeRDP sent an invalid display update');
    }
    return { x, y, width, height, screenWidth, screenHeight, rgba: new Uint8ClampedArray(data.buffer, data.byteOffset + 24, width * height * 4) };
}
class FreeRDPError extends Error {
    constructor(code) {
        super(`FreeRDP connection failed (0x${code.toString(16).padStart(8, '0')})`);
        this.code = code;
    }
    // Only explicit logon failure / wrong password should discard a remembered password. The generic
    // authentication error also covers CredSSP, unsupported mechanisms and transport failures.
    kind() { return [0x20014, 0x20015].includes(this.code) ? 2 : undefined; }
}
exports.FreeRDPError = FreeRDPError;
const SESSION_END_REASONS = {
    0x10001: 'The server disconnected the session.',
    0x10002: 'The server signed out the session.',
    0x10003: 'The session reached its idle time limit.',
    0x10004: 'The session reached its sign-in time limit.',
    0x10005: 'Another connection took over the session.',
    0x1000b: 'The remote user disconnected the session.',
    0x1000c: 'The remote user signed out.',
};
class FreeRDPProcess {
    constructor(runtime = 'native') {
        this.runtime = runtime;
        this.frameCount = 0;
        this.child = null;
        this.relay = null;
        this.closed = false;
        this.connected = false;
        this.started = new Promise((resolve, reject) => { this.ready = resolve; this.failed = reject; });
        this.ended = new Promise(resolve => { this.finish = resolve; });
    }
    get stats() { return this.relay?.stats ?? null; }
    async connect(options) {
        // Attach the rejection handler before any async setup or child event can fail.
        const started = this.started;
        started.catch(() => undefined);
        try {
            if (this.runtime === 'wasm') {
                (0, freerdpWasm_1.requireFreeRDPWasm)();
            }
            else {
                requireFreeRDP();
            }
            const authorities = freeRDPAuthorities(options.authorities ?? (0, authorities_1.certificateAuthorities)() ?? tls_1.rootCertificates);
            this.relay = await freeRDPRelay(options.open);
            if (this.closed) {
                this.relay.close();
                throw new Error('FreeRDP connection cancelled');
            }
            const child = this.child = this.runtime === 'wasm'
                ? await freerdpWasm_1.FreeRDPWasmProcess.create(this.relay, helperEnvironment())
                : (0, child_process_1.spawn)(nativeHelperPath(), [], { stdio: 'pipe', windowsHide: true, env: helperEnvironment() });
            if (this.closed) {
                child.kill();
                throw new Error('FreeRDP connection cancelled');
            }
            const frames = new FreeRDPFrames();
            const timer = setTimeout(() => this.fail(new Error('FreeRDP connection timed out')), 45000);
            started.then(() => clearTimeout(timer), () => clearTimeout(timer));
            child.once('error', (error) => this.fail(this.runtime === 'wasm' ? error : new Error('Could not start the FreeRDP helper. Rebuild it for this computer.')));
            child.stdin.on('error', () => this.fail(new Error('The FreeRDP helper stopped reading input' + (process.platform === 'win32' ? '. Check that the Microsoft Visual C++ 2015–2022 Redistributable is installed; see the compatibility guide.' : ''))));
            // Do not surface FreeRDP logs: native libraries can log authentication details.
            child.stderr.resume();
            child.stdout.on('data', data => {
                try {
                    frames.push(data, (type, payload) => this.receive(type, payload, options));
                }
                catch (error) {
                    this.fail(error);
                }
            });
            child.once('close', (code, signal) => {
                if (!this.closed) {
                    this.fail(helperStopped(code, signal));
                }
            });
            // Trust stores can exceed one IPC frame. Flush bounded chunks before the start frame; the helper
            // accumulates these under its own total limit before it opens any network connection.
            for (let at = 0; at < authorities.length; at += 64 * 1024) {
                if (this.closed) {
                    throw new Error('FreeRDP connection cancelled');
                }
                await new Promise((resolve, reject) => child.stdin.write(ipcFrame('A', authorities.subarray(at, at + 64 * 1024)), error => error ? reject(error) : resolve()));
            }
            this.send('S', freeRDPStart(options, this.relay));
        }
        catch (error) {
            this.fail(error);
        }
        return started;
    }
    receive(type, data, options) {
        if (this.closed) {
            return;
        }
        if (type === 'C') {
            let accepted = false;
            try {
                if (data.length < 8 || data.readUInt32BE(4) > data.length - 8) {
                    throw new Error('Invalid FreeRDP certificate message');
                }
                const reasonLength = data.readUInt32BE(4);
                const reason = data.subarray(8, 8 + reasonLength).toString();
                const cert = new crypto_1.X509Certificate(data.subarray(8 + reasonLength));
                const valid = data.readUInt32BE(0) === 1;
                const details = (0, authorities_1.certificateDetails)(cert.toLegacyObject(), { name: options.host, reason, authorities: options.authorities ? [...options.authorities] : undefined });
                options.certificate(cert.fingerprint256, valid, reason, details);
                accepted = true;
            }
            catch { /* The service records the problem and presents its existing certificate prompt after this attempt. */ }
            this.send('C', Buffer.from([+accepted]));
        }
        else if (type === 'N' && data.length === 0) {
            let accepted = false;
            try {
                options.withoutNla();
                accepted = true;
            }
            catch { }
            this.send('N', Buffer.from([+accepted]));
        }
        else if (type === 'F') {
            options.frame(decodeNativeFrame(data));
        }
        else if (['l', 'f', 'a', 'q', 's'].includes(type)) {
            options.clipboardFiles?.(type, data);
        }
        else if (type === 'T') {
            options.remoteText?.(data.toString('utf8'));
        }
        else if (type === 'B' && data.length === 0) {
            this.frameCount++;
        }
        else if (type === 'D' && data.length === 8 && !this.connected) {
            const width = data.readUInt32BE(0), height = data.readUInt32BE(4);
            if (width < 200 || width > 7680 || height < 200 || height > 4320) {
                throw new Error('Invalid FreeRDP desktop size');
            }
            this.connected = true;
            this.ready({ width, height });
        }
        else if ((type === 'E' || type === 'X') && data.length === 8) {
            const code = data.readUInt32BE(0), reason = data.readUInt32BE(4);
            if (type === 'E' || code && !SESSION_END_REASONS[code]) {
                this.fail(this.relay?.failure ?? new FreeRDPError(code));
                return;
            }
            this.finish({ reason: SESSION_END_REASONS[code] ?? `FreeRDP ended the connection (0x${reason.toString(16)})` });
            this.shutdown();
        }
        else {
            throw new Error('FreeRDP sent an unexpected IPC message');
        }
    }
    send(type, payload) {
        if (this.closed || !this.child) {
            return;
        }
        // During freerdp_connect the helper reads certificate/NLA decisions directly from stdin. User input
        // must not get ahead of those replies and be mistaken for a refusal.
        if (!this.connected && ['K', 'M', 'R', 'P', 'W', 'o', 'q', 's'].includes(type)) {
            return;
        }
        // A child that has stalled must not accumulate an unbounded queue of mouse/keyboard events.
        if (this.child.stdin.writableLength > 4 * MAX_FILE_FRAME) {
            this.fail(new Error('FreeRDP input stopped responding'));
            return;
        }
        this.child.stdin.write(ipcFrame(type, payload));
    }
    /** Narrows the clipboard's ways while connected; the helper drops what may no longer go. */
    narrowClipboard(ways) {
        this.send('W', numbers((ways.toRemote ? 1 : 0) | (ways.fromRemote ? 2 : 0)));
    }
    /** Offers this computer's clipboard text to the server; text larger than one IPC frame isn't sent. */
    sendClipboardText(text) {
        const data = Buffer.from(text, 'utf8');
        if (data.length > MAX_FRAME || text.includes('\0')) {
            return false;
        }
        this.send('P', data);
        return true;
    }
    async run() {
        const end = await this.ended;
        if (end.error) {
            throw end.error;
        }
        return { reason: () => end.reason };
    }
    fail(error) {
        if (this.closed) {
            return;
        }
        this.failed(error);
        this.finish({ error });
        this.shutdown();
    }
    shutdown() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.failed(new Error('FreeRDP connection cancelled'));
        this.finish({});
        this.relay?.close();
        this.child?.stdin.destroy();
        // Terminate the process even while freerdp_connect or a certificate callback is blocked.
        this.child?.kill();
        const child = this.child;
        if (child) {
            const timer = (0, timers_1.setTimeout)(() => { if (child.exitCode === null && child.signalCode === null) {
                child.kill('SIGKILL');
            } }, 1000);
            timer.unref();
            child.once('close', () => (0, timers_1.clearTimeout)(timer));
        }
    }
}
exports.FreeRDPProcess = FreeRDPProcess;
