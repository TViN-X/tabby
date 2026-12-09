"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_H264_DECODERS = void 0;
exports.createH264Decoder = createH264Decoder;
/** Active and retiring browser decoders together, within one desktop session. */
exports.MAX_H264_DECODERS = 16;
/**
 * Keep the vendor instance intact: IronRDP calls its endSurfaces hook even without another video frame, and the
 * decoder owns pending-byte accounting, retiring decoders, readbacks and statistics. Capacity exhaustion follows
 * its normal failure path, which reconnects without H.264; the plugin must not evict its private surface state.
 */
function createH264Decoder(Decoder, options = {}) {
    return new Decoder({ ...options, maxDecoders: exports.MAX_H264_DECODERS });
}
