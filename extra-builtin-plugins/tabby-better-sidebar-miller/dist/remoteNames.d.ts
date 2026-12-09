/**
 * A name in a remote directory that nothing there occupies yet.
 *
 * The Explorer spelling — `report (2).pdf` — because that is the one users
 * already read without thinking, and because it leaves the extension at the end
 * where every other tool looks for it.
 *
 * `taken` is passed in rather than read here: the caller has just listed the
 * directory, and re-reading it per file would be one round trip per collision.
 * Names produced by this call are the caller's to add to that set, so a batch
 * of collisions does not hand two files the same new name.
 */
export declare function freeRemoteName(name: string, taken: Set<string>): string;
