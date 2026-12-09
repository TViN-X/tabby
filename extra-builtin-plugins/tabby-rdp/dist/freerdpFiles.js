"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_FILE_MESSAGE = exports.MAX_FILE_LIST = void 0;
exports.encodeFileList = encodeFileList;
exports.decodeFileList = decodeFileList;
exports.freeRDPFileProvider = freeRDPFileProvider;
const fileTransfer_1 = require("./fileTransfer");
const freerdp_1 = require("./freerdp");
const DESCRIPTOR_SIZE = 592;
exports.MAX_FILE_LIST = 4 + fileTransfer_1.MAX_ENTRIES * DESCRIPTOR_SIZE;
exports.MAX_FILE_MESSAGE = fileTransfer_1.MAX_RANGE + 12;
/** MS-RDPECLIP FILEGROUPDESCRIPTORW; its fields are little endian, unlike the helper IPC. */
function encodeFileList(files) {
    if (!files.length || files.length > fileTransfer_1.MAX_ENTRIES) {
        throw new Error('Too many clipboard files, or an empty offer');
    }
    const data = Buffer.alloc(4 + files.length * DESCRIPTOR_SIZE);
    data.writeUInt32LE(files.length);
    files.forEach((file, i) => {
        const full = checkedPath(file.path ? `${file.path}\\${file.name}` : file.name);
        // No huge-file capability is negotiated. Reject rather than silently truncate a size or a name.
        if (full.length >= 260 || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > 0xffffffff) {
            throw new Error('Clipboard file names must fit 259 UTF-16 characters and files must be smaller than 4 GiB');
        }
        const offset = 4 + i * DESCRIPTOR_SIZE;
        data.writeUInt32LE(0x44, offset); // FD_ATTRIBUTES | FD_FILESIZE
        data.writeUInt32LE(file.isDirectory ? 0x10 : 0x80, offset + 36);
        data.writeUInt32LE(file.isDirectory ? 0 : file.size, offset + 68);
        data.write(full, offset + 72, 520, 'utf16le');
    });
    return data;
}
function checkedPath(name) {
    if (!name || name.includes('\0') || name.startsWith('/') || name.startsWith('\\') || name.includes('/')) {
        throw new Error('Invalid clipboard file path');
    }
    const parts = name.split('\\');
    if (parts.some(part => !part || part === '.' || part === '..' || /[<>:"|?*\x00-\x1f]/.test(part))) {
        throw new Error('Invalid clipboard file path');
    }
    return parts.join('\\');
}
function decodeFileList(data) {
    if (data.length < 4 || data.length > exports.MAX_FILE_LIST) {
        throw new Error('Invalid clipboard file list length');
    }
    const count = data.readUInt32LE(0);
    if (count > fileTransfer_1.MAX_ENTRIES || data.length !== 4 + count * DESCRIPTOR_SIZE) {
        throw new Error('Invalid clipboard file count');
    }
    return Array.from({ length: count }, (_, i) => {
        const offset = 4 + i * DESCRIPTOR_SIZE;
        const text = data.subarray(offset + 72, offset + 592).toString('utf16le');
        const end = text.indexOf('\0');
        if (end < 0) {
            throw new Error('Unterminated clipboard file name');
        }
        const full = checkedPath(text.slice(0, end));
        const parts = full.split('\\'), name = parts.pop();
        const flags = data.readUInt32LE(offset);
        const size = flags & 0x40 ? data.readUInt32LE(offset + 64) * 0x100000000 + data.readUInt32LE(offset + 68) : 0;
        if (!Number.isSafeInteger(size)) {
            throw new Error('Invalid clipboard file size');
        }
        return { name, path: parts.length ? parts.join('\\') : undefined, size,
            isDirectory: !!(flags & 4 && data.readUInt32LE(offset + 36) & 0x10) };
    });
}
/** Uses the existing JS transfer provider and disk/UI policy; no IronRDP WASM instance is needed. */
function freeRDPFileProvider(Base, send, ways, localOffer) {
    return class extends Base {
        constructor() {
            super(...arguments);
            this.localGeneration = 0;
            this.remoteGeneration = 0;
            this.requests = new Map();
            this.downloads = new Map();
        }
        discardFileContentsRequest(stream) { this.requests.delete(stream); }
        downloadFile(file, index) {
            if (this.availableFiles[index] !== file) {
                throw new Error('The remote clipboard changed before this file could be saved');
            }
            const handle = super.downloadFile(file, index);
            handle.completion.finally(() => this.downloads.delete(handle.transferId)).catch(() => undefined);
            return handle;
        }
        dispose() {
            this.requests.clear();
            this.downloads.clear();
            super.dispose();
        }
        sendInitiateFileCopy(files) {
            if (!ways().toRemote) {
                throw new Error('Clipboard files cannot go to this desktop');
            }
            const descriptors = encodeFileList(files);
            for (const [stream, generation] of this.requests) {
                send('s', (0, freerdp_1.numbers)(generation, stream, 1));
            }
            this.requests.clear();
            this.localGeneration = (this.localGeneration + 1) >>> 0;
            localOffer();
            send('o', Buffer.concat([(0, freerdp_1.numbers)(this.localGeneration), descriptors]));
        }
        sendRequestFileContents(stream, index, flags, position, size) {
            if (!ways().fromRemote) {
                throw new Error('Clipboard files cannot come from this desktop');
            }
            if (!Number.isSafeInteger(position) || position < 0 || size > fileTransfer_1.MAX_RANGE) {
                throw new Error('Invalid file contents request');
            }
            if (flags === 1 && !this.downloads.has(stream)) {
                this.downloads.set(stream, this.remoteGeneration);
            }
            if (this.downloads.get(stream) !== this.remoteGeneration) {
                throw new Error('The remote clipboard changed during the download');
            }
            send('q', (0, freerdp_1.numbers)(this.remoteGeneration, stream, index, flags, position % 0x100000000, Math.floor(position / 0x100000000), size));
        }
        sendSubmitFileContents(stream, error, data) {
            const generation = this.requests.get(stream);
            this.requests.delete(stream);
            if (generation === undefined) {
                return;
            }
            const refused = error || !ways().toRemote || generation !== this.localGeneration || data.length > fileTransfer_1.MAX_RANGE;
            send('s', Buffer.concat([(0, freerdp_1.numbers)(generation, stream, +refused), refused ? Buffer.alloc(0) : Buffer.from(data)]));
        }
        receive(type, data) {
            if (type === 'l' && data.length === 4) {
                this.remoteGeneration = data.readUInt32BE(0);
                for (const [stream, generation] of this.requests) {
                    send('s', (0, freerdp_1.numbers)(generation, stream, 1));
                }
                this.requests.clear();
                // Without clipboard locking, a new offer invalidates unfinished downloads.
                for (const stream of this.downloads.keys()) {
                    this.handleFileContentsResponse({ streamId: stream, isError: true, data: new Uint8Array() });
                }
                this.downloads.clear();
                this.handleFilesAvailable([], undefined);
            }
            else if (type === 'f' && data.length >= 4) {
                if (!ways().fromRemote || data.readUInt32BE(0) !== this.remoteGeneration) {
                    return;
                }
                try {
                    this.handleFilesAvailable(decodeFileList(data.subarray(4)), undefined);
                }
                catch (error) {
                    this.emit('error', { message: error.message });
                }
            }
            else if (type === 'a' && data.length === 5) {
                if (data.readUInt32BE(0) === this.localGeneration) {
                    this.handleFormatListResponse(data[4] === 1);
                }
            }
            else if (type === 'q' && data.length === 28) {
                this.beforeFileContentsRequest?.();
                const generation = data.readUInt32BE(0), stream = data.readUInt32BE(4);
                const position = data.readUInt32BE(16) + data.readUInt32BE(20) * 0x100000000;
                if (generation !== this.localGeneration || !ways().toRemote || !Number.isSafeInteger(position) || this.requests.has(stream) || this.requests.size >= 1024) {
                    send('s', (0, freerdp_1.numbers)(generation, stream, 1));
                    return;
                }
                this.requests.set(stream, generation);
                this.handleFileContentsRequest({ streamId: stream, index: data.readUInt32BE(8), flags: data.readUInt32BE(12), position, size: data.readUInt32BE(24) });
            }
            else if (type === 's' && data.length >= 8) {
                const stream = data.readUInt32BE(0);
                if (!this.downloads.has(stream)) {
                    return;
                }
                this.handleFileContentsResponse({ streamId: stream, isError: !!data.readUInt32BE(4) || !ways().fromRemote, data: data.subarray(8) });
            }
            else {
                throw new Error('Invalid FreeRDP clipboard message');
            }
        }
    };
}
