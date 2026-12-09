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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DiagnosticLog = exports.MAX_BYTES = exports.MAX_LINE = exports.DIAGNOSTIC_LEVELS = void 0;
exports.diagnosticLevel = diagnosticLevel;
exports.logDirectory = logDirectory;
exports.washed = washed;
exports.logFileName = logFileName;
/**
 * A desktop's diagnostic log file (Settings › Remote Desktop › Settings › Diagnostics): what the connection does, from
 * the plugin and from IronRDP at its debug or trace level, for a bug report. One file per desktop opened while the
 * setting is on, named after the time and the desktop, in a folder of the user's own, readable by the user alone
 * (mode 600 in a 700 folder; on Windows, the roaming profile's own permissions).
 *
 * What is written is washed first (see `washed`): IronRDP's licensing and security PDUs print their keying material
 * as its length only (upstream IronRDP #2344), and anything that still looks like a key, a token or a blob of bytes is replaced
 * with its length here too, so a trace a user hands over carries the shape of the exchange and not its secrets.
 */
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
exports.DIAGNOSTIC_LEVELS = ['off', 'debug', 'trace'];
function diagnosticLevel(value) {
    return value === 'debug' || value === 'trace' ? value : 'off';
}
/** Where the files go: next to Tabby's config (its own, per-user folder), or in the home folder without one. */
function logDirectory(configPath) {
    return configPath ? path.join(path.dirname(configPath), 'tabby-rdp-logs') : path.join(os.homedir(), '.tabby-rdp-logs');
}
/** The longest a line is kept (a PDU printed whole can run to megabytes). */
exports.MAX_LINE = 4096;
/** The most a file takes; past it, a last line says so and the rest is dropped. */
exports.MAX_BYTES = 32 * 1024 * 1024;
/**
 * `line` with what could be a secret taken out: a list of bytes as Rust prints one (`[12, 34, …]`, eight or more),
 * a run of 32 or more hex digits (a key, a token, a fingerprint), and the proxy's token where one is given. Each is
 * replaced with its length, so that the shape of what was logged stays.
 */
function washed(line, token) {
    if (token) {
        line = line.split(token).join('<token withheld>');
    }
    line = line.replace(/\[\s*(?:\d{1,3}\s*,\s*){7,}\d{1,3}\s*,?\s*\]/g, list => `<${(list.match(/\d{1,3}/g) ?? []).length} bytes withheld>`);
    line = line.replace(/\b[0-9A-Fa-f]{32,}\b/g, hex => `<${hex.length} hex digits withheld>`);
    return line;
}
/** What the log file is named: the moment it was opened and the desktop, as a file name can have them. */
function logFileName(name, at = new Date()) {
    const stamp = at.toISOString().replace(/\.\d+Z$/, '').replace('T', '_').replace(/:/g, '-');
    const safe = name.replace(/[^\p{L}\p{N}._@-]+/gu, '_').replace(/^[._]+|[._]+$/g, '').slice(0, 60) || 'desktop';
    return `tabby-rdp_${stamp}_${safe}.log`;
}
class DiagnosticLog {
    constructor(dir, name, level, token = () => null, header = []) {
        this.level = level;
        this.token = token;
        this.tail = Promise.resolve();
        this.written = 0;
        this.full = false;
        this.closed = false;
        /** Why the file couldn't be opened, if it couldn't. */
        this.failure = null;
        this.file = path.join(dir, logFileName(name));
        this.handle = fs.promises.mkdir(dir, { recursive: true, mode: 0o700 })
            .then(() => fs.promises.open(this.file, 'a', 0o600))
            .catch((error) => {
            this.failure = error?.message ?? String(error);
            return null;
        });
        this.line('log', `tabby-rdp diagnostic log, level ${level}: ${name}`);
        for (const text of header) {
            this.line('log', text);
        }
        this.line('log', 'Keys, passwords, licenses, tokens and other byte strings are left out of this file (shown as their length).');
    }
    /** Writes a line as `<time> <source> <text>`, washed and cut; from the plugin (`source` 'plugin') or IronRDP. */
    line(source, text) {
        if (this.closed || this.full) {
            return;
        }
        const cut = text.length > exports.MAX_LINE ? `${text.slice(0, exports.MAX_LINE)}… (${text.length - exports.MAX_LINE} characters more)` : text;
        const entry = `${new Date().toISOString()} ${source} ${washed(cut, this.token())}\n`;
        this.written += entry.length;
        let out = entry;
        if (this.written > exports.MAX_BYTES) {
            this.full = true;
            out = `${new Date().toISOString()} log The log has reached ${exports.MAX_BYTES / 1024 / 1024} MB; nothing more is written.\n`;
        }
        this.tail = this.tail.then(async () => {
            const handle = await this.handle;
            await handle?.appendFile(out);
        }).catch(() => undefined);
    }
    /** Writes what is queued and closes the file. */
    close() {
        if (this.closed) {
            return this.tail;
        }
        this.closed = true;
        this.tail = this.tail.then(async () => {
            const handle = await this.handle;
            await handle?.close();
        }).catch(() => undefined);
        return this.tail;
    }
}
exports.DiagnosticLog = DiagnosticLog;
