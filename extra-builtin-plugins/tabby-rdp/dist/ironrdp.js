"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IronRDPLoader = void 0;
/** Loads and compiles once; every connection attempt gets fresh glue, classes, memory and allocator. */
class IronRDPLoader {
    constructor(load) {
        this.load = load;
        this.source = null;
    }
    /** `logSink`: given each of the instance's log lines in place of the console (the diagnostic log file). */
    async create(level, logSink) {
        const pending = this.source ??= this.load();
        let source;
        try {
            source = await pending;
        }
        catch (error) {
            if (this.source === pending) {
                this.source = null;
            }
            throw error;
        }
        // A failed/trapped instance does not invalidate shared compiled code or another desktop's instance.
        return source.createBackend(source.module, level, logSink);
    }
}
exports.IronRDPLoader = IronRDPLoader;
