"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HostCompatibility = void 0;
exports.headerAutoHide = headerAutoHide;
exports.terminalInputs = terminalInputs;
exports.createHostCompatibility = createHostCompatibility;
function headerAutoHide(value) {
    return value === 'automatic' || value === 'always' ? value : 'never';
}
function text(value) {
    return typeof value === 'string' && value.trim() ? value.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 256) || null : null;
}
function read(source) {
    try {
        return source?.();
    }
    catch {
        return undefined;
    }
}
/** Ranges spanning multiple majors, URLs and workspace aliases cannot establish a single major. */
function declaredMajor(declaration) {
    const match = declaration?.match(/^[~^]?(\d+)(?:\.(?:\d+|x|\*)(?:\.(?:\d+|x|\*))?)?(?:-[\da-z.-]+)?(?:\+[\da-z.-]+)?$/i);
    const major = match ? Number(match[1]) : NaN;
    return Number.isSafeInteger(major) ? major : null;
}
/** Shared terminal DOM adapter; keep desktop layers and forms in agreement about the input they cover. */
function terminalInputs(container) {
    return Array.from(container.querySelectorAll('textarea.xterm-helper-textarea'));
}
/** An Angular factory provides one instance per plugin window; this module itself needs no Angular runtime. */
class HostCompatibility {
    constructor(sources) {
        const xtermDeclaration = text(read(() => {
            const terminal = sources.terminalPackage?.();
            return text(terminal?.dependencies?.['@xterm/xterm']) ?? text(terminal?.devDependencies?.['@xterm/xterm']);
        }));
        this.info = Object.freeze({
            name: text(read(sources.name)), version: text(read(sources.version)), platform: text(sources.platform),
            electron: text(sources.electron), node: text(sources.node), xtermDeclaration,
            xtermMajor: declaredMajor(xtermDeclaration),
        });
    }
    snapshot(pane) {
        return {
            ...this.info,
            capabilities: {
                terminalInput: pane ? terminalInputs(pane).length > 0 : null,
            },
        };
    }
    /** Local build information and observed capabilities only; no config, accounts, paths or connection details. */
    diagnosticLines(pane) {
        const info = this.snapshot(pane);
        const { terminalInput } = info.capabilities;
        const input = terminalInput === null ? 'unobserved' : terminalInput ? 'available' : 'unavailable';
        return [
            `Host: ${info.name ?? 'unknown'} ${info.version ?? 'unknown'} on ${info.platform ?? 'unknown'}`,
            `Runtime: Electron ${info.electron ?? 'unknown'}, Node ${info.node ?? 'unknown'}`,
            `Terminal: xterm ${info.xtermDeclaration ?? 'unknown'} (host declaration)`,
            `Compatibility: terminal input ${input}`,
        ];
    }
}
exports.HostCompatibility = HostCompatibility;
/** Prefer Tabby's public version API; optional metadata reads never become requirements for operating a desktop. */
function createHostCompatibility(platform) {
    return new HostCompatibility({
        name: () => require('@electron/remote').app.getName(),
        version: () => platform.getAppVersion(),
        platform: process.platform, electron: process.versions.electron, node: process.versions.node,
        terminalPackage: () => require('tabby-terminal/package.json'),
    });
}
