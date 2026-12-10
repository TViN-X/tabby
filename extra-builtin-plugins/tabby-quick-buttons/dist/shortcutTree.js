"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ShortcutTree = exports.visibleScopes = exports.isValidCommandText = void 0;
function isValidCommandText(text) {
    return !!text.trim() && !/[\x00-\x1f\x7f-\x9f]/.test(text);
}
exports.isValidCommandText = isValidCommandText;
function visibleScopes(scopes, profile) {
    const visible = [{ profileId: null, title: 'Общие' }];
    if (profile?.id) {
        visible.push({ profileId: profile.id, title: profile.name || profile.id });
    }
    return visible.map(scope => {
        const saved = scopes.find(item => item.profileId === scope.profileId);
        return { ...scope, saved, entries: saved?.entries ?? [] };
    });
}
exports.visibleScopes = visibleScopes;
class ShortcutTree {
    groupKeys = new WeakMap();
    trackEntry = (_index, entry) => entry.kind === 'group' ? this.groupKey(entry) : entry;
    search(scopes, text) {
        const query = text.trim().toLocaleLowerCase();
        if (!query) {
            return [];
        }
        return this.groups(scopes).flatMap(({ scope, parentPath, entries, location }) => entries.flatMap((entry, index) => entry.kind === 'command' && entry.title.toLocaleLowerCase().includes(query)
            ? [{ scope, parentPath, index, entry, location }]
            : []));
    }
    groups(scopes) {
        const groups = [];
        const visit = (scope, parentPath, entries, location) => {
            groups.push({ scope, parentPath, entries, location });
            entries.forEach((entry, index) => {
                if (entry.kind === 'group') {
                    visit(scope, parentPath.concat(index), entry.entries, `${location} / ${entry.title}`);
                }
            });
        };
        scopes.forEach(scope => visit(scope, [], scope.entries, scope.title));
        return groups;
    }
    location(scope, path) {
        const names = [scope.title];
        let entries = scope.entries;
        for (const index of path) {
            const group = entries[index];
            if (group?.kind !== 'group') {
                break;
            }
            names.push(group.title);
            entries = group.entries;
        }
        return names.join(' / ');
    }
    entriesAt(entries, path) {
        for (const index of path) {
            const group = entries[index];
            if (group?.kind !== 'group') {
                return undefined;
            }
            entries = group.entries;
        }
        return entries;
    }
    move(origin, scope, path, requestedIndex) {
        const source = this.copyScope(origin.scope);
        const destination = origin.scope === scope ? source : this.copyScope(scope);
        const from = this.entriesAt(source.entries, origin.parentPath);
        const to = this.entriesAt(destination.entries, path);
        const command = from?.[origin.index];
        if (!from || !to || command?.kind !== 'command') {
            return undefined;
        }
        const index = requestedIndex ?? to.length;
        const insertAt = index - Number(from === to && origin.index < index);
        from.splice(origin.index, 1);
        to.splice(insertAt, 0, command);
        return destination === source
            ? new Map([[scope, source]])
            : new Map([[origin.scope, source], [scope, destination]]);
    }
    edit(scope, path, index, entry, deleting) {
        const updated = this.copyScope(scope);
        const entries = this.entriesAt(updated.entries, path);
        if (!entries) {
            return undefined;
        }
        if (index === undefined) {
            entries.push({ ...entry, title: entry.title.trim() });
            return updated;
        }
        const existing = entries[index];
        if (existing?.kind !== entry.kind) {
            return undefined;
        }
        if (deleting) {
            entries.splice(index, 1);
        }
        else if (existing.kind === 'group') {
            existing.title = entry.title.trim();
        }
        else {
            entries[index] = { ...entry, title: entry.title.trim() };
        }
        return updated;
    }
    copyScope(scope) {
        return { profileId: scope.profileId, entries: this.copyEntries(scope.entries) };
    }
    copyEntries(entries) {
        return entries.map(entry => {
            if (entry.kind === 'command') {
                return entry;
            }
            const group = { ...entry, entries: this.copyEntries(entry.entries) };
            this.groupKeys.set(group, this.groupKey(entry));
            return group;
        });
    }
    groupKey(group) {
        let key = this.groupKeys.get(group);
        if (!key) {
            key = Symbol();
            this.groupKeys.set(group, key);
        }
        return key;
    }
}
exports.ShortcutTree = ShortcutTree;
