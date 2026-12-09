"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RDP_CLIENT_LABELS = void 0;
exports.ownRDPClient = ownRDPClient;
exports.rdpClient = rdpClient;
exports.isRDPElement = isRDPElement;
exports.RDP_CLIENT_LABELS = {
    ironrdp: 'IronRDP',
    freerdp: 'FreeRDP',
};
/** An absent or invalid override follows the global setting. Existing installations keep IronRDP. */
function ownRDPClient(value) {
    return value === 'freerdp-wasm' ? 'freerdp' : value === 'ironrdp' || value === 'freerdp' ? value : undefined;
}
function rdpClient(value) {
    return ownRDPClient(value) ?? 'ironrdp';
}
/** Both clients keep their canvas in a shadow root, whose host is document.activeElement. */
function isRDPElement(element) {
    return element?.tagName === 'IRON-REMOTE-DESKTOP' || !!element?.classList?.contains?.('trd-freerdp');
}
