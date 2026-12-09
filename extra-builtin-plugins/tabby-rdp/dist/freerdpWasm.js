"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FreeRDPWasmProcess = void 0;
exports.freeRDPWasmPath = freeRDPWasmPath;
exports.hasFreeRDPWasm = hasFreeRDPWasm;
exports.requireFreeRDPWasm = requireFreeRDPWasm;
const fs_1 = require("fs");
const path_1 = require("path");
const net_1 = require("net");
const events_1 = require("events");
const stream_1 = require("stream");
const worker_threads_1 = require("worker_threads");
const crypto_1 = require("crypto");
function freeRDPWasmPath() { return (0, path_1.join)(__dirname, '..', 'wasm/freerdp/tabby-freerdp.js'); }
function hasFreeRDPWasm() { return (0, fs_1.existsSync)(freeRDPWasmPath()) && (0, fs_1.existsSync)(freeRDPWasmPath().replace(/\.js$/, '.wasm')); }
function requireFreeRDPWasm() {
    if (!hasFreeRDPWasm()) {
        throw new Error('The FreeRDP WebAssembly build is missing. Install a complete tabby-rdp package or choose another client.');
    }
}
/** Same bounded framed transport as the native client, backed by a WASM worker instead of a helper executable. */
class FreeRDPWasmProcess extends events_1.EventEmitter {
    constructor() {
        super();
        this.stdout = new stream_1.PassThrough();
        this.stderr = new stream_1.PassThrough();
        this.exitCode = null;
        this.signalCode = null;
        this.connections = new Set();
        this.ended = false;
        this.stdin = new stream_1.Writable({ write: (data, _encoding, done) => {
                if (!this.worker || this.ended) {
                    done(new Error('FreeRDP WebAssembly stopped'));
                    return;
                }
                this.inputDone = done;
                this.worker.postMessage({ type: 'input', data: new Uint8Array(data) });
            }, final: done => { this.worker?.postMessage({ type: 'eof' }); done(); } });
    }
    static async create(relay, env) {
        requireFreeRDPWasm();
        const child = new FreeRDPWasmProcess();
        const { WebSocketServer } = require('ws');
        // Only this worker knows the path; browser origins are never accepted. The TCP relay independently
        // authenticates the 64-byte token before opening SSH, RD Gateway, or a direct remote connection.
        child.server = new WebSocketServer({ host: '127.0.0.1', port: 0, maxPayload: 16 * 1024 * 1024, perMessageDeflate: false,
            verifyClient: (info) => !info.origin && info.req.url === `/${relay.token}` });
        child.server.on('connection', (websocket) => {
            const socket = (0, net_1.connect)({ host: '127.0.0.1', port: relay.port });
            child.connections.add(websocket);
            child.connections.add(socket);
            const close = () => { websocket.terminate(); socket.destroy(); child.connections.delete(websocket); child.connections.delete(socket); };
            websocket.on('error', close);
            websocket.on('close', close);
            socket.on('error', close);
            // ws queues its close frame after earlier sends. A clean TCP end must preserve the
            // server's final disconnect/error-info PDU; errors and explicit kills still abort.
            socket.on('end', () => websocket.close());
            socket.on('close', (failed) => failed ? close() : websocket.close());
            websocket.on('message', (data, binary) => {
                if (!binary) {
                    close();
                    return;
                }
                if (!socket.write(data)) {
                    websocket.pause();
                }
            });
            socket.on('drain', () => websocket.resume());
            socket.on('data', data => { socket.pause(); websocket.send(data, (error) => error ? close() : socket.resume()); });
        });
        await new Promise((resolve, reject) => { child.server.once('listening', resolve); child.server.once('error', reject); });
        child.server.on('error', () => { child.emit('error', new Error('FreeRDP WebAssembly transport failed')); child.kill(); });
        try {
            const config = { module: freeRDPWasmPath(), websocket: `ws://127.0.0.1:${child.server.address().port}/${relay.token}` };
            let events;
            if (process.type === 'renderer') {
                // Electron's renderer cannot host Node pthreads. A utility process can, and contains runtime failures.
                const remote = require('@electron/remote');
                const utility = remote.getBuiltin('utilityProcess')
                    .fork((0, path_1.join)(__dirname, 'freerdpWasmWorker.js'), [], { env, stdio: 'pipe', serviceName: 'tabby-rdp FreeRDP WebAssembly' });
                utility.stdout?.on('data', () => { });
                utility.stderr?.on('data', () => { });
                // Remote calls are synchronous RPC through Electron's main process. Keep only process creation
                // there: pixel chunks and input acknowledgements use a direct renderer/utility message port.
                child.worker = { postMessage: message => utility.postMessage(message), terminate: async () => utility.kill() };
                const ipc = require('electron').ipcRenderer;
                const channelName = 'tabby-rdp-freerdp-' + (0, crypto_1.randomBytes)(16).toString('hex');
                const channel = new (remote.getBuiltin('MessageChannelMain'))();
                const messagePort = await new Promise((resolve, reject) => {
                    const receive = (event) => { clearTimeout(timer); resolve(event.ports[0]); };
                    const timer = setTimeout(() => { ipc.removeListener(channelName, receive); reject(new Error('FreeRDP message channel timed out')); }, 10000);
                    ipc.once(channelName, receive);
                    try {
                        utility.postMessage({ type: 'port' }, [channel.port2]);
                        remote.getCurrentWebContents().postMessage(channelName, null, [channel.port1]);
                    }
                    catch (error) {
                        clearTimeout(timer);
                        ipc.removeListener(channelName, receive);
                        reject(error);
                    }
                });
                events = new events_1.EventEmitter();
                messagePort.onmessage = event => events.emit('message', event.data);
                messagePort.onmessageerror = () => events.emit('error', new Error('FreeRDP message channel failed'));
                utility.on('error', (error) => events.emit('error', error));
                utility.on('exit', (code) => events.emit('exit', code));
                child.worker = { postMessage: message => messagePort.postMessage(message), terminate: async () => { messagePort.close(); utility.kill(); } };
                child.unload = () => { child.kill(); };
                window.addEventListener('beforeunload', child.unload);
            }
            else {
                events = new worker_threads_1.Worker((0, path_1.join)(__dirname, 'freerdpWasmWorker.js'), { env, workerData: config });
                child.worker = events;
            }
            events.on('message', (message) => {
                if (message.type === 'ready') {
                    child.worker?.postMessage({ type: 'init', config });
                }
                else if (message.type === 'input-ack') {
                    const done = child.inputDone;
                    child.inputDone = undefined;
                    done?.();
                }
                else if (message.type === 'output') {
                    const accepted = child.stdout.write(Buffer.from(message.data));
                    const ack = () => child.worker?.postMessage({ type: 'output-ack' });
                    if (accepted) {
                        ack();
                    }
                    else {
                        child.stdout.once('drain', ack);
                    }
                }
                else if (message.type === 'failure') {
                    child.emit('error', new Error(message.message));
                    child.kill();
                }
                else if (message.type === 'exit') {
                    child.exitCode = message.code;
                    child.kill();
                }
            });
            events.on('error', () => { child.emit('error', new Error('FreeRDP WebAssembly worker failed')); child.kill(); });
            events.on('exit', (code) => {
                child.exitCode ??= code;
                child.kill();
                child.stdout.end();
                child.stderr.end();
                child.emit('close', child.exitCode, child.signalCode);
            });
        }
        catch (error) {
            child.kill();
            throw error;
        }
        return child;
    }
    kill(signal = 'SIGTERM') {
        if (this.ended) {
            return false;
        }
        this.ended = true;
        if (this.unload) {
            window.removeEventListener('beforeunload', this.unload);
            this.unload = undefined;
        }
        this.signalCode = this.exitCode === null ? signal : null;
        this.server?.close();
        for (const connection of this.connections) {
            connection.terminate?.();
            connection.destroy?.();
        }
        this.connections.clear();
        this.worker?.terminate().catch(() => undefined);
        const done = this.inputDone;
        this.inputDone = undefined;
        done?.(new Error('FreeRDP WebAssembly stopped'));
        return true;
    }
}
exports.FreeRDPWasmProcess = FreeRDPWasmProcess;
