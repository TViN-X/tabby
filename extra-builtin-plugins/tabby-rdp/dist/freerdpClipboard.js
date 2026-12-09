"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FreeRDPClipboard = void 0;
exports.freeRDPClipboardLog = freeRDPClipboardLog;
/** The log line for the clipboard a FreeRDP connection was set up with (IronRDP's says the same of pictures and files). */
function freeRDPClipboardLog(mode) {
    return `clipboard: ${mode === 'both' ? 'both ways' : mode === 'fromRemote' ? 'only from the remote desktop (this computer\'s is neither read nor sent)'
        : 'off (no clipboard channel)'}${mode === 'off' ? '' : '; FreeRDP shares text and files'}`;
}
/**
 * Text through FreeRDP's clipboard channel: the helper's 'P' message offers this computer's text to the server, and 'T'
 * brings what the server's clipboard gets. As IronRDP's component does (see clipboard.ts), the clipboard goes only
 * while the desktop has the focus (and Tabby is the app in front): this computer's is read then, every 100 ms, and only
 * a change is sent; what the server's gets is written here then, or, from a desktop without the focus, the latest of
 * it once it has the focus again; and it is remembered, so that it isn't sent straight back. A desktop in the
 * background can't change this computer's clipboard. In view only no clipboard goes either way, and what the desktop's
 * clipboard gets meanwhile is dropped. Entering it withdraws what this side offered, if that is still the latest on the
 * server's clipboard (a copy of the server's own since is left alone); leaving it offers that again. The helper reports every server format list, including copies without text.
 *
 * The ways are asked on every turn: a narrowing while connected (see RemoteDesktopService.applyClipboard) stops the
 * sending at once, and is passed on to the helper (`narrow`), which drops what it was holding for the server.
 * Nothing is read before `start`, once the connection is up. File offers suppress text polling until pasted.
 */
/** How soon the same text from the server counts as the same copy announced again (see FreeRDPClipboard.remote). */
const REPEATED_COPY_MS = 1500;
class FreeRDPClipboard {
    /** A file offer must not be overwritten by the text already on the local clipboard. */
    localFiles() {
        this.pending = undefined;
        this.offered = true;
        if (this.ways().toRemote) {
            try {
                this.last = this.io.read();
            }
            catch { }
        }
    }
    remoteChanged() { this.pending = undefined; this.offered = false; this.withdrawn = false; }
    constructor(io, ways, 
    /** `focused`: the desktop has the focus; `viewOnly`: it is in view only. */
    focus, interval = 100, now = Date.now) {
        this.io = io;
        this.ways = ways;
        this.focus = focus;
        this.interval = interval;
        this.now = now;
        this.paused = false;
        this.filesPending = () => false;
        /** Whether the latest on the server's clipboard is what this side offered, as far as this side knows. */
        this.offered = false;
        /** Whether entering view only withdrew what this side offered, which leaving it offers again. */
        this.withdrawn = false;
        // The ways the connection was set up with, which the helper has.
        this.told = ways();
    }
    /** Starts the turns, once the connection is up. */
    start() {
        this.timer ??= setInterval(() => this.poll(), this.interval);
    }
    /** One turn: passes a narrowing on, then, with the focus, writes what came and sends what changed here. */
    poll() {
        const ways = this.ways();
        if (ways.toRemote !== this.told.toRemote || ways.fromRemote !== this.told.fromRemote) {
            this.told = ways;
            this.io.narrow(ways);
        }
        if (this.focus.viewOnly()) {
            // Entering view only: what the helper still holds for the server is withdrawn, if it is still the latest
            // there, and the clipboard here is offered again once view only ends.
            if (!this.paused) {
                this.paused = true;
                if (this.offered && ways.toRemote) {
                    this.offered = false;
                    this.withdrawn = true;
                    this.io.send('');
                }
            }
            this.pending = undefined;
            return;
        }
        if (this.paused) {
            this.paused = false;
            if (this.withdrawn) {
                this.withdrawn = false;
                this.last = undefined;
            }
        }
        if (!this.focus.focused()) {
            return;
        }
        if (this.pending !== undefined) {
            const text = this.pending;
            this.pending = undefined;
            if (ways.fromRemote) {
                this.last = text;
                this.io.write(text);
            }
        }
        if (!ways.toRemote || this.filesPending()) {
            return;
        }
        let text;
        try {
            text = this.io.read();
        }
        catch {
            return;
        }
        if (text !== this.last) {
            this.last = text;
            this.offered = text !== '';
            this.io.send(text);
        }
    }
    /** Text the server's clipboard got, if it may come: written here now with the focus, else once it has it. */
    remote(text) {
        // The server's own copy: the latest there, which leaving view only doesn't overwrite.
        this.offered = false;
        this.withdrawn = false;
        if (!this.ways().fromRemote || this.focus.viewOnly()) {
            return;
        }
        // Windows can announce one copy more than once. The same text again within a moment is that copy, not a new
        // one, and mustn't overwrite what was copied here in between.
        const at = this.now();
        if (this.lastRemote?.text === text && at - this.lastRemote.at < REPEATED_COPY_MS) {
            return;
        }
        this.lastRemote = { text, at };
        if (this.focus.focused()) {
            this.pending = undefined;
            this.last = text;
            this.io.write(text);
        }
        else {
            this.pending = text;
        }
    }
    /** Sends this computer's clipboard text now, focus or not (paste to all), if it may go and not in view only. */
    sendNow() {
        if (!this.ways().toRemote || this.focus.viewOnly()) {
            throw new Error('this computer\'s clipboard doesn\'t go to this desktop');
        }
        const text = this.io.read();
        this.last = text;
        this.offered = text !== '';
        this.io.send(text);
    }
    stop() {
        clearInterval(this.timer);
        this.timer = undefined;
    }
}
exports.FreeRDPClipboard = FreeRDPClipboard;
