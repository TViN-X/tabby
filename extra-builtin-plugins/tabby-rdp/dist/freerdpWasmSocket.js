"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_WASM_SOCKET_BACKLOG = void 0;
exports.boundedWebSocket = boundedWebSocket;
/** Maximum data retained by a WASM socket when its peer stops reading. */
exports.MAX_WASM_SOCKET_BACKLOG = 64 * 1024 * 1024;
/** Used only in the isolated WASM worker, before Emscripten loads its ws constructor. */
function boundedWebSocket(Socket, overflow) {
    return class extends Socket {
        constructor() {
            super(...arguments);
            this.overflowed = false;
        }
        send(data, ...args) {
            if (this.overflowed) {
                return;
            }
            const size = typeof data === 'string' ? Buffer.byteLength(data) : data?.byteLength ?? data?.length ?? 0;
            if (!Number.isSafeInteger(size) || size < 0 || this.bufferedAmount + size > exports.MAX_WASM_SOCKET_BACKLOG) {
                this.overflowed = true;
                this.terminate();
                overflow();
                return;
            }
            super.send(data, ...args);
        }
    };
}
