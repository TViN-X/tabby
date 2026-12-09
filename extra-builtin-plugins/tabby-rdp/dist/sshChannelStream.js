"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SSHChannelStream = void 0;
const stream_1 = require("stream");
const byteQueue_1 = require("./byteQueue");
/**
 * What may wait in the stream for its reader. The channel can't be told to slow down (russh hands the data over as
 * it arrives), so a reader that has stopped for good would otherwise have the whole of what the server sends pile up
 * here.
 */
const MAX_PENDING = 64 * 1024 * 1024;
/** Node Duplex over an SSH channel, so tls.connect() can run on top of it. */
class SSHChannelStream extends stream_1.Duplex {
    constructor(channel) {
        super();
        this.channel = channel;
        /**
         * What arrived while the reader wasn't reading, in one queue rather than as the pieces it came in: the server (or
         * the host on the way) decides how small those are, and each one kept as it came costs far more than its bytes (a
         * byte at a time, hundreds of times as much). Handed on in one piece once the reader asks again.
         */
        this.held = new byteQueue_1.ByteQueue();
        /** The reader said to stop (push returned false): what comes is held until it asks again. */
        this.waiting = false;
        /** The channel ended while something was held: the end goes after it. */
        this.ending = false;
        channel.data$.subscribe({
            next: d => {
                const piece = Buffer.from(d.buffer, d.byteOffset, d.byteLength);
                if (!this.waiting) {
                    this.waiting = !this.push(piece);
                    return;
                }
                this.held.push(piece);
                if (this.held.length + this.readableLength > MAX_PENDING) {
                    this.destroy(new Error('the desktop\'s data isn\'t being read: connection closed'));
                }
            },
            error: e => this.destroy(e instanceof Error ? e : new Error(String(e))),
        });
        channel.eof$.subscribe(() => this.channelEnded());
        channel.closed$.subscribe(() => {
            this.channelEnded();
            // What the reader hasn't taken yet still goes (the last of what the desktop sent: why it ended, say), and
            // the stream ends after it. A reader that never takes it destroys the stream itself (as the proxy does).
            if (this.readableEnded) {
                this.destroy();
            }
            else {
                this.once('end', () => this.destroy());
            }
        });
    }
    /** The channel's end: after what is held, if anything is. */
    channelEnded() {
        if (this.held.length) {
            this.ending = true;
        }
        else {
            this.push(null);
        }
    }
    // The channel pushes whenever data arrives; the reader asking again only takes what was held meanwhile.
    _read() {
        this.waiting = false;
        if (this.held.length) {
            this.waiting = !this.push(this.held.take(this.held.length));
        }
        if (this.ending && !this.held.length) {
            this.ending = false;
            this.push(null);
        }
    }
    _write(chunk, _encoding, callback) {
        this.channel.write(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)).then(() => callback(), callback);
    }
    _final(callback) {
        this.channel.eof().then(() => callback(), () => callback());
    }
    _destroy(error, callback) {
        this.channel.close().catch(() => null);
        callback(error);
    }
}
exports.SSHChannelStream = SSHChannelStream;
