"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Output = exports.MAX_OUTPUT = void 0;
exports.isSSHTab = isSSHTab;
exports.isConnected = isConnected;
exports.openTcpStream = openTcpStream;
exports.execStream = execStream;
exports.pingRemote = pingRemote;
exports.tooMuchOutput = tooMuchOutput;
exports.execRemote = execRemote;
const sshChannelStream_1 = require("./sshChannelStream");
function isSSHTab(tab) {
    // The profile is set when the tab is created; sshSession only once it connects.
    return tab?.profile?.type === 'ssh' && !!tab.element?.nativeElement;
}
// SSH sessions Tabby has torn down. They still say `open` afterwards, and the tab keeps them until it reconnects.
const destroyed = new WeakSet();
const watched = new WeakSet();
/** Whether the tab's SSH connection is up (not closed, not torn down). */
function isConnected(tab) {
    const session = tab.sshSession;
    if (!session) {
        return false;
    }
    if (!watched.has(session)) {
        watched.add(session);
        // willDestroy$ completes after it fires, so subscribing late still reports it.
        const mark = () => destroyed.add(session);
        session.willDestroy$?.subscribe({ next: mark, complete: mark });
    }
    return !!session.open && !destroyed.has(session);
}
function client(tab) {
    const ssh = tab.sshSession?.ssh;
    if (!isConnected(tab) || typeof ssh?.openTCPForwardChannel !== 'function') {
        throw new Error('The SSH connection is not open');
    }
    return ssh;
}
/** A direct-tcpip channel to host:port as the remote sees it (e.g. its own 127.0.0.1), as a Node stream. */
async function openTcpStream(tab, host, port) {
    const ssh = client(tab);
    const session = tab.sshSession;
    const channel = await ssh.activateChannel(await ssh.openTCPForwardChannel({
        addressToConnectTo: host,
        portToConnectTo: port,
        originatorAddress: '127.0.0.1',
        originatorPort: 0,
    }));
    const stream = new sshChannelStream_1.SSHChannelStream(channel);
    // When Tabby tears the SSH session down (dropped connection, Reconnect), its channels don't report closing:
    // end the stream then, so the desktop notices instead of freezing.
    const gone = session?.willDestroy$?.subscribe(() => stream.destroy(new Error('the SSH connection closed')));
    stream.once('close', () => gone?.unsubscribe());
    return stream;
}
/**
 * A command on the remote whose stdin and stdout are the stream (a session channel, no PTY): e.g. `ssh -W` run there,
 * for a tunnel that goes on from the remote. Its stderr is not part of it.
 */
async function execStream(tab, command) {
    const ssh = client(tab);
    const session = tab.sshSession;
    const channel = await ssh.activateChannel(await ssh.openSessionChannel());
    const stream = new sshChannelStream_1.SSHChannelStream(channel);
    await channel.requestExec(command);
    const gone = session?.willDestroy$?.subscribe(() => stream.destroy(new Error('the SSH connection closed')));
    stream.once('close', () => gone?.unsubscribe());
    return stream;
}
/**
 * One round trip to the SSH server: opening a session channel waits for the server's confirmation, and nothing
 * runs on the remote until a command is requested on it, so this costs next to nothing there.
 */
async function pingRemote(tab) {
    const ssh = client(tab);
    const started = performance.now();
    const channel = await ssh.openSessionChannel();
    const ms = performance.now() - started;
    ssh.activateChannel(channel).then((c) => c.close()).catch(() => null);
    return ms;
}
// Printed after a command's output, so that execRemote knows all of it arrived.
const END = '__trd_exec_end__';
/**
 * What a command's output may be at most. The plugin's commands print a few lines (a host's VMs: a line each); a host
 * that sends more is sending what it likes, which would otherwise all be kept, and parsed, on the thread that runs
 * Tabby's window.
 */
exports.MAX_OUTPUT = 4 * 1024 * 1024;
/** What a command that printed more than MAX_OUTPUT fails with. */
function tooMuchOutput() {
    return new Error(`Remote command printed more than ${exports.MAX_OUTPUT / 1024 / 1024} MB where a few lines were expected: stopped reading it`);
}
/**
 * A command's output as it arrives, up to MAX_OUTPUT: copied into one buffer of its own, grown by doubling, rather than
 * kept as the pieces it came in. A host can send its output a byte at a time, and millions of one-byte pieces take far
 * more memory as pieces than as bytes.
 */
class Output {
    constructor() {
        this.buffer = Buffer.alloc(0);
        /** How much has come; past MAX_OUTPUT, more than it (the rest isn't kept). */
        this.size = 0;
    }
    get overflowed() {
        return this.size > exports.MAX_OUTPUT;
    }
    /** Adds what came; false once there is more than MAX_OUTPUT. */
    add(piece) {
        if (this.size + piece.byteLength > exports.MAX_OUTPUT) {
            this.size = exports.MAX_OUTPUT + 1;
            return false;
        }
        if (this.size + piece.byteLength > this.buffer.length) {
            const grown = Buffer.allocUnsafe(Math.min(exports.MAX_OUTPUT, Math.max(this.buffer.length * 2, this.size + piece.byteLength, 64 * 1024)));
            this.buffer.copy(grown, 0, 0, this.size);
            this.buffer = grown;
        }
        this.buffer.set(piece, this.size);
        this.size += piece.byteLength;
        return true;
    }
    /** What has come so far (not past MAX_OUTPUT). */
    bytes() {
        return this.buffer.subarray(0, Math.min(this.size, exports.MAX_OUTPUT));
    }
}
exports.Output = Output;
/**
 * Picks up data for a closed channel that Tabby's russh binding received after the close. Its data, EOF and close
 * events come through separate callbacks, in no fixed order, and the close drops the channel's data subscription:
 * later data waits in a new buffer that nothing reads (seen with Tabby 1.0.237 on Windows).
 * Reported upstream: https://github.com/Eugeny/russh-napi/issues/3
 */
function drainLateData(ssh, id, take) {
    const data = ssh.events?.data$;
    if (typeof data?.subscribe !== 'function') {
        return;
    }
    data.subscribe(id).subscribe(take).unsubscribe();
    data.closeChannel?.(id);
}
/** Runs `command` on the remote with `stdin`, returns stdout. No PTY, no exit status (russh doesn't expose it). */
async function execRemote(tab, command, stdin = '', timeoutMs = 60000) {
    const ssh = client(tab);
    // One limit on time for all of it, from opening the channel on: a server that never confirms the channel, or the
    // command, would otherwise keep whatever waits for the answer (a VM scan, a desktop's setup) waiting for good.
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Remote command timed out after ${timeoutMs / 1000}s`)), timeoutMs);
    });
    timeout.catch(() => null);
    const opening = Promise.resolve().then(() => ssh.openSessionChannel()).then((c) => ssh.activateChannel(c));
    const output = new Output();
    // Whether END has come: looked for in what is new and the end of what came before, since it can straddle the two.
    let ended = false;
    let overflow = () => null;
    const overflowed = new Promise((_, reject) => { overflow = reject; });
    overflowed.catch(() => null);
    let channel = null;
    const take = (d) => {
        if (output.overflowed) {
            return;
        }
        const from = Math.max(0, output.size - (END.length - 1));
        if (!output.add(d)) {
            channel?.close().catch(() => null);
            return overflow(tooMuchOutput());
        }
        ended ||= output.bytes().includes(END, from);
    };
    try {
        channel = await Promise.race([opening, timeout]);
        const closed = new Promise(resolve => channel.closed$.subscribe(() => resolve()));
        channel.data$.subscribe(take);
        // What the host sends meanwhile counts too: past MAX_OUTPUT it ends this, whatever step it is at.
        const started = (async () => {
            await channel.requestExec(`${command}\necho ${END}`);
            if (stdin) {
                await channel.write(new Uint8Array(Buffer.from(stdin)));
            }
            await channel.eof();
        })();
        started.catch(() => null);
        await Promise.race([started, timeout, overflowed]);
        await Promise.race([closed, timeout, overflowed]);
    }
    finally {
        clearTimeout(timer);
        if (channel) {
            channel.close().catch(() => null);
        }
        else {
            // A channel that opens after the time is up is closed then.
            opening.then((c) => c?.close(), () => null).catch(() => null);
        }
    }
    for (let i = 0; i < 40 && !ended && !output.overflowed; i++) {
        await new Promise(resolve => setTimeout(resolve, 50));
        drainLateData(ssh, channel.id, take);
    }
    if (output.overflowed) {
        throw tooMuchOutput();
    }
    // Decoded once, all of it: a character's bytes can straddle two pieces.
    const result = output.bytes().toString('utf8');
    const end = result.lastIndexOf(END);
    return end < 0 ? result : result.slice(0, end);
}
