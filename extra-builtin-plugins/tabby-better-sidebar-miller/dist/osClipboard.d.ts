/// <reference types="node" />
/// <reference types="node" />
/**
 * The `FileNameW` block Explorer writes: UTF-16LE paths, each terminated by a
 * NUL, the whole list terminated by a second one.
 */
export declare function parseFileNameW(buffer: Buffer): string[];
/** The `text/uri-list` block Linux file managers write: one `file://` URI per line, `#` starts a comment. */
export declare function parseUriList(text: string): string[];
/** A `file://` URI as a local path, or null for anything else. */
export declare function localPathFromUri(value: string): string | null;
/**
 * The local files on the clipboard right now, filtered to paths that still
 * exist. Empty when the clipboard holds files from elsewhere (a text copy, a
 * web page, a format this module does not know).
 */
export declare function readOsFilePaths(): string[];
