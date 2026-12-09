"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ASK_GATEWAY_ACCOUNT = void 0;
exports.accountsOf = accountsOf;
exports.newAccountId = newAccountId;
exports.signInName = signInName;
exports.signInParts = signInParts;
exports.accountKey = accountKey;
/** A separate gateway sign-in prompt. The '@' cannot occur in a saved account's id. */
exports.ASK_GATEWAY_ACCOUNT = '@ask';
/** The usable entries of `remoteDesktop.accounts` (hand-written ones may lack fields). */
function accountsOf(store) {
    const list = Array.isArray(store?.accounts) ? store.accounts : [];
    const seen = new Set();
    return list.flatMap((a) => {
        const id = typeof a?.id === 'string' ? a.id.trim() : '';
        const username = typeof a?.username === 'string' ? a.username.trim() : '';
        if (!/^[A-Za-z0-9_-]+$/.test(id) || !username || seen.has(id)) {
            return [];
        }
        seen.add(id);
        const domain = typeof a.domain === 'string' && a.domain.trim() ? a.domain.trim() : undefined;
        return [{ id, name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : signInName({ username, domain }), username,
                ...domain ? { domain } : {}, ...typeof a.credentialRevision === 'string' ? { credentialRevision: a.credentialRevision } : {} }];
    });
}
/** A new account's id: nothing in it but that it is unused. */
function newAccountId(taken) {
    for (;;) {
        const id = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
        if (!taken.some(a => a.id === id)) {
            return id;
        }
    }
}
/** What the account signs in as: DOMAIN\user, or the user name as typed when it names its domain itself. */
function signInName(account) {
    return account.domain && !/[\\@]/.test(account.username) ? `${account.domain}\\${account.username}` : account.username;
}
/**
 * The user name and domain a sign-in goes to the server with, for either client: DOMAIN\user split at its backslash,
 * and any other name as typed, with `domain` (the desktop's) beside it. A PAM proxy's name keeps its backslash inside
 * square brackets (senhasegura's `vault-user[DOMAIN\target-user@device]`) and is read whole by the proxy, which finds
 * its target there, so a name with a bracket before its backslash goes as typed too. A leading backslash names no
 * domain at all (as other RDP clients read it): the rest goes as typed, without one, for a proxy whose name has a
 * backslash of its own outside brackets (WALLIX's `DOMAIN\user@target:login`).
 */
function signInParts(username, domain) {
    const bare = /^\\(.+)$/.exec(username);
    if (bare) {
        return { username: bare[1], domain: '' };
    }
    const split = /^([^\\[\]]+)\\(.+)$/.exec(username);
    return split ? { username: split[2], domain: split[1] } : { username, domain };
}
/** Where the keychain keeps an account's password (next to the desktops' own entries, which are session keys). */
function accountKey(id) {
    return `account#${id}`;
}
