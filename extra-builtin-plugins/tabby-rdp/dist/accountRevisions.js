"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountRevisions = exports.ACCOUNT_REMEMBER_UNAVAILABLE = void 0;
const crypto_1 = require("crypto");
/** No secrets: invalidates old sign-in forms in other windows before an account edit touches the store. */
const PREFIX = 'tabby-rdp.account-revision.';
exports.ACCOUNT_REMEMBER_UNAVAILABLE = 'To remember this password, save the account again in Settings and reopen this sign-in form.';
class AccountRevisions {
    constructor(storage = () => window.localStorage, coordinated = () => !!globalThis.navigator?.locks) {
        this.storage = storage;
        this.coordinated = coordinated;
    }
    /** A prompt may remember only when this window's account agrees with the shared revision. */
    capture(account) {
        const revision = account.credentialRevision ?? '';
        return this.current(account.id, revision) ? revision : undefined;
    }
    current(id, revision) {
        if (revision === undefined || !this.coordinated()) {
            return false;
        }
        try {
            const shared = this.storage().getItem(PREFIX + id);
            return shared === null || shared === revision;
        }
        catch {
            return false;
        }
    }
    /** Synchronous publication: older writers fail their next check, including one already waiting on a store. */
    change(id) {
        if (!this.coordinated()) {
            throw new Error('Saved account changes are unavailable. Restart or update Tabby and try again.');
        }
        const revision = (0, crypto_1.randomUUID)();
        // A failed write must stop the edit: a revision held only in this window cannot invalidate another's form.
        try {
            this.storage().setItem(PREFIX + id, revision);
        }
        catch {
            throw new Error('Saved account changes are unavailable. Restart Tabby and try again.');
        }
        return revision;
    }
}
exports.AccountRevisions = AccountRevisions;
