"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVER_BACKLOG = exports.FLOW_WINDOW = void 0;
exports.normalizeFingerprint = normalizeFingerprint;
exports.withoutToken = withoutToken;
exports.startRDCleanPathProxy = startRDCleanPathProxy;
// RDCleanPath proxy for the IronRDP web client. The proxy itself runs in the plugin's network helper (helper/, a
// process of its own, see proxyHelper.ts): the WASM client talks WebSocket to it; it opens the upstream stream (a
// TCP connection of its own, a stream carried from here over an SSH channel, or a tunnel through an RD Gateway),
// forwards the X.224 request, terminates TLS, has this side decide on the server's certificate, hands the cert chain
// back to the client (for CredSSP), then relays. What is decided stays here: the certificate, a server without
// Network Level Authentication, the gateway's account; and so does the room for answers (ServerFlow).
const crypto_1 = require("crypto");
const promises_1 = require("dns/promises");
const net_1 = require("net");
const stream_1 = require("stream");
const authorities_1 = require("./authorities");
const proxyHelper_1 = require("./proxyHelper");
/** A SHA-256 fingerprint as `AB:CD:…` (openssl and Node print it so), from any hex spelling; '' if it isn't one. */
function normalizeFingerprint(value) {
    const hex = String(value ?? '').replace(/[\s:]/g, '').toUpperCase();
    return /^[0-9A-F]{64}$/.test(hex) ? hex.match(/../g).join(':') : '';
}
function fingerprintOf(der) {
    return normalizeFingerprint((0, crypto_1.createHash)('sha256').update(der).digest('hex'));
}
/**
 * What answers to the remote's requests may have taken of memory, read for it, handed to the connection or waiting in
 * the proxy for the server (see ServerFlow): four of the largest parts of files a request gets.
 */
exports.FLOW_WINDOW = 64 * 1024 * 1024;
/** A WebSocket message from the client: RDP PDUs, at most a few megabytes for a shared drive's read. */
const MAX_MESSAGE = 32 * 1024 * 1024;
/** Data waiting for the client past this pauses the server, until half of it is gone. */
const HIGH_WATER = 8 * 1024 * 1024;
/**
 * What may wait in the proxy for a server that doesn't take it, before the connection ends (the helper's
 * ServerBacklog). Answers keep within FLOW_WINDOW of it and one message more (see ServerFlow), so the rest of what the
 * client sends (input, sound, and the clipboard's answers, which nothing else bounds) always has HIGH_WATER at least.
 */
exports.SERVER_BACKLOG = exports.FLOW_WINDOW + MAX_MESSAGE + HIGH_WATER;
/** The answer to a server without Network Level Authentication where nobody decides otherwise: refused. */
function refuseWithoutNla() {
    throw new Error('the server doesn\'t use Network Level Authentication');
}
/**
 * `text` without the proxy's token. IronRDP's error for an address it couldn't connect to names the address, whose path
 * is the token, and such an error goes to the desktop's status line and its log, which "Copy log" hands out.
 */
function withoutToken(text, proxy) {
    return proxy?.token ? text.split(proxy.token).join('…') : text;
}
function isDirect(upstream) {
    return !!upstream && typeof upstream === 'object' && !(upstream instanceof stream_1.Duplex) && !!upstream.direct;
}
function isGateway(upstream) {
    return !!upstream && typeof upstream === 'object' && !(upstream instanceof stream_1.Duplex) && !!upstream.gateway && !!upstream.target;
}
/**
 * A server's addresses as this computer's resolver gives them (the hosts file, mDNS, a VPN's DNS), as Node's own
 * connections had them, with the label its failures name it by.
 */
async function resolved(host, port) {
    const label = `${host.includes(':') ? `[${host}]` : host}:${port}`;
    const addresses = (0, net_1.isIP)(host) ? [host] : (await (0, promises_1.lookup)(host, { all: true, verbatim: true })).map(a => a.address);
    return { kind: 'direct', host, port, label, addresses };
}
async function startRDCleanPathProxy(openUpstream, checkCertificate, log = () => { }, options = { withoutNla: refuseWithoutNla }) {
    // Called from JavaScript without the decision, the proxy still refuses such servers rather than let them through.
    if (typeof options.withoutNla !== 'function') {
        options = { ...options, withoutNla: refuseWithoutNla };
    }
    const authorities = options.tls?.ca;
    const helper = await proxyHelper_1.Helper.start();
    let failure = null;
    const stats = { bytesIn: 0, bytesOut: 0 };
    // The room (see ServerFlow): what was taken for answers and not read from the connection since, what waits for
    // the server as last reported, and what waits for room. Once the proxy is closed there is room for good: nothing
    // more goes anywhere.
    let owed = 0;
    let backlog = 0;
    let roomWaiters = [];
    let shut = false;
    const hasRoom = () => shut || owed + backlog < exports.FLOW_WINDOW;
    const roomMade = () => {
        if (roomWaiters.length && hasRoom()) {
            const go = roomWaiters;
            roomWaiters = [];
            go.forEach(f => f());
        }
    };
    let closed = false;
    const connections = new Map();
    const connection = (id) => {
        let c = connections.get(id);
        if (!c) {
            c = { leaving: new AbortController() };
            connections.set(id, c);
        }
        return c;
    };
    // An event's fields as the helper has to send them; one that doesn't stops the helper (see Helper.onEvent),
    // rather than leaving a connection unknown or the room a NaN that never makes room again.
    const conn = (body) => {
        if (!Number.isSafeInteger(body?.conn) || body.conn < 0) {
            throw new Error('no connection number');
        }
        return body.conn;
    };
    const count = (value, otherwise) => {
        if (value === undefined) {
            return otherwise;
        }
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
            throw new Error(`a count of ${String(value)}`);
        }
        return value;
    };
    helper.onEvent = (event, body, blobs) => {
        switch (event) {
            case 'log':
                log(String(body?.message ?? ''));
                break;
            case 'accepted':
                failure = null;
                connection(conn(body));
                break;
            case 'closed': {
                // The client has gone: what is still being opened for it stops.
                const id = conn(body);
                connections.get(id)?.leaving.abort();
                connections.delete(id);
                break;
            }
            case 'gatewayOpened':
                connections.get(conn(body))?.gateway?.opened?.();
                break;
            case 'flow': {
                // All of it read before any is taken, so that a report with one bad count changes nothing.
                const read = count(body?.read, 0);
                const waiting = count(body?.backlog, 0);
                const bytesIn = count(body?.bytesIn, stats.bytesIn);
                const bytesOut = count(body?.bytesOut, stats.bytesOut);
                // What was handed to a connection that ended (or was replaced) went with it: the next starts with all
                // the room. What the proxy read from the connection is no longer waiting there.
                if (body?.reset) {
                    owed = 0;
                }
                owed = Math.max(0, owed - read);
                backlog = waiting;
                stats.bytesIn = bytesIn;
                stats.bytesOut = bytesOut;
                roomMade();
                break;
            }
            case 'tap': {
                if (!options.tap) {
                    break;
                }
                if ((body?.direction !== 'in' && body?.direction !== 'out') ||
                    (body?.kind !== '' && body.kind !== 'x224') || blobs.length !== 1) {
                    throw new Error('malformed PDU trace event');
                }
                try {
                    options.tap(body.direction, blobs[0], body.kind === 'x224' ? 'x224' : undefined);
                }
                catch (e) {
                    log(`trace: ${e?.message ?? e}`);
                }
                break;
            }
        }
    };
    // Open one (see open): what a connection's requests share; past its end, nothing is kept for it.
    const of = (id) => connections.get(id) ?? { leaving: new AbortController() };
    const open = async (c, destination, stream) => {
        const upstream = await openUpstream(destination, c.leaving.signal);
        if (isDirect(upstream)) {
            return { body: await resolved(upstream.direct.host, upstream.direct.port) };
        }
        if (isGateway(upstream)) {
            c.gateway = upstream;
            let via;
            if (isDirect(upstream.via)) {
                via = await resolved(upstream.via.direct.host, upstream.via.direct.port);
            }
            else {
                if (c.leaving.signal.aborted) {
                    throw new Error('the desktop was closed meanwhile');
                }
                helper.bridge(stream, await upstream.via());
                via = { kind: 'stream' };
            }
            return {
                body: {
                    kind: 'gateway', gateway: upstream.gateway, target: upstream.target, clientName: upstream.clientName ?? 'tabby-rdp',
                    timeoutMs: upstream.timeoutMs ?? 20000, via,
                },
            };
        }
        helper.bridge(stream, upstream);
        return { body: { kind: 'stream' } };
    };
    helper.onRequest = async (method, body, blobs) => {
        const c = of(body.conn);
        switch (method) {
            case 'open': {
                // The helper numbered the stream it would run over; one not opened (another way, a failure) is let go.
                helper.expect(body.stream);
                try {
                    return await open(connection(body.conn), String(body.destination), body.stream);
                }
                finally {
                    helper.unused(body.stream);
                }
            }
            case 'withoutNla':
                await options.withoutNla();
                return;
            case 'certificate': {
                // The chain as the server sent it (DER), and the helper's verdict on it; the name is checked here.
                const gateway = body.scope === 'gateway' ? c.gateway : undefined;
                const name = body.scope === 'gateway' ? gateway?.gateway.host : options.serverName;
                const peer = (0, authorities_1.peerCertificate)(blobs, authorities);
                const { valid, reason } = (0, authorities_1.validity)(name, !!body.chainOk, String(body.reason ?? ''), peer);
                // Where the chain stands and whether it is for the name, which the reason it isn't valid can hide (see
                // certificateDetails), by the authorities it was checked against.
                const details = (0, authorities_1.certificateDetails)(peer, name && !valid ? { name, authorities: authorities ?? undefined, reason } : undefined);
                const fingerprint = fingerprintOf(blobs[0]);
                if (body.scope === 'gateway') {
                    if (!gateway) {
                        throw new Error('the gateway\'s certificate came for no gateway');
                    }
                    await gateway.checkCertificate(fingerprint, valid, reason, details);
                    return;
                }
                await checkCertificate(fingerprint, valid, reason, details);
                // A server without NLA, let through before TLS: what let it through is held to its certificate.
                if (body.nla === false && options.withoutNlaCertificate) {
                    await options.withoutNlaCertificate(fingerprint);
                }
                return;
            }
            case 'gatewayAccount': {
                if (!c.gateway) {
                    throw new Error('an account was asked for no gateway');
                }
                // The account goes only to a connection still wanted: not once the desktop has closed or its client
                // has gone, which the sign-in (a prompt, say) may have taken long enough for.
                const gone = () => closed || c.leaving.signal.aborted;
                if (gone()) {
                    throw new Error('the desktop was closed meanwhile');
                }
                const account = await c.gateway.account();
                if (gone()) {
                    throw new Error('the desktop was closed meanwhile');
                }
                return { body: { username: account.username, domain: account.domain ?? '', password: account.password } };
            }
            case 'failure': {
                failure = String(body.message ?? '');
                if (body.signIn) {
                    c.gateway?.refused?.(failure);
                }
                log(body.stage === 'relay' ? `RDCleanPath relay ended: ${failure}` : `RDCleanPath failed: ${failure}`);
                return;
            }
        }
        throw new proxyHelper_1.CodedError(`unknown method ${method}`, 'unknown');
    };
    helper.exited.then(exit => {
        if (!exit.expected) {
            failure = `the network helper stopped unexpectedly (${(0, proxyHelper_1.describeExit)(exit)})`;
            log(failure);
        }
        for (const c of connections.values()) {
            c.leaving.abort();
        }
        connections.clear();
        shut = true;
        owed = 0;
        roomMade();
    });
    let started;
    try {
        started = await helper.request('start', {
            autologon: !!options.autologon,
            serverName: options.serverName ?? '',
            handshakeTimeoutMs: options.handshakeTimeoutMs ?? 0,
            trace: !!options.tap,
        }, [Buffer.from((0, authorities_1.authoritiesPem)(authorities))]);
    }
    catch (e) {
        helper.kill();
        throw e;
    }
    const token = String(started.body.token);
    return {
        url: `ws://127.0.0.1:${Number(started.body.port)}/${token}`,
        token,
        stats,
        get failure() { return failure; },
        get backlog() { return backlog; },
        get ended() { return closed || helper.ended; },
        stopped: helper.exited.then(() => undefined),
        close: () => {
            if (closed) {
                return;
            }
            closed = true;
            // What is still being opened or asked for stops now, not once the helper has gone.
            for (const c of connections.values()) {
                c.leaving.abort();
            }
            // Nothing more goes to the server: what waited for room goes on, and finds the end.
            shut = true;
            owed = 0;
            roomMade();
            helper.close();
        },
        room: hasRoom,
        // Counted only as a number of bytes: anything else would leave the room unknown, and every answer waiting.
        spend: (bytes) => {
            if (bytes > 0) {
                owed += bytes;
            }
        },
        refund: (bytes) => {
            if (bytes > 0) {
                owed = Math.max(0, owed - bytes);
                roomMade();
            }
        },
        whenRoom: () => hasRoom() ? Promise.resolve() : new Promise(resolve => roomWaiters.push(resolve)),
    };
}
