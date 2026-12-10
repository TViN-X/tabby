"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuickButtonsComponent = void 0;
const core_1 = require("@angular/core");
const tabby_core_1 = require("tabby-core");
const tabby_terminal_1 = require("tabby-terminal");
const floatingButton_1 = require("./floatingButton");
const quickButtons_styles_1 = require("./quickButtons.styles");
const quickButtons_view_1 = require("./quickButtons.view");
const shortcutTree_1 = require("./shortcutTree");
const commandDragType = 'application/x-tabby-quick-button';
const defaultAppearance = { color: null, opacity: 100 };
const hexColor = /^#[0-9a-f]{6}$/i;
let QuickButtonsComponent = class QuickButtonsComponent {
    app;
    config;
    notifications;
    zone;
    target = null;
    scopes = [];
    managing = false;
    editor = null;
    appearanceDraft = null;
    busy = false;
    error = '';
    dragged = null;
    dropTarget = null;
    pinned = false;
    searchQuery = '';
    floatingButton = new floatingButton_1.FloatingButton(() => {
        if (!this.pinned && !this.managing) {
            this.close();
        }
    }, () => this.notifications.info('Панель быстрых команд перемещена. Не удалось сохранить позицию в этом окне.'));
    panelContext;
    editorOpener;
    dock;
    doneButton;
    set editorFocus(field) {
        if (field) {
            queueMicrotask(() => field.nativeElement.focus());
        }
    }
    tree = new shortcutTree_1.ShortcutTree();
    trackEntry = this.tree.trackEntry;
    constructor(app, config, notifications, zone) {
        this.app = app;
        this.config = config;
        this.notifications = notifications;
        this.zone = zone;
    }
    get activeTerminal() {
        const tab = this.app.activeTab;
        const pane = tab instanceof tabby_core_1.SplitTabComponent ? tab.getFocusedTab() : tab;
        return pane instanceof tabby_terminal_1.BaseTerminalTabComponent ? pane : null;
    }
    get expanded() {
        return this.target !== null && this.target === this.activeTerminal;
    }
    get settings() {
        return this.config.store.quickButtons;
    }
    get buttonAppearance() {
        const { floatingButtonColor: color, floatingButtonOpacity: opacity } = this.settings;
        return {
            color: typeof color === 'string' && hexColor.test(color) ? color : defaultAppearance.color,
            opacity: typeof opacity === 'number' && Number.isFinite(opacity)
                ? Math.max(0, Math.min(100, opacity)) : defaultAppearance.opacity,
        };
    }
    get editing() {
        return this.editor !== null || this.appearanceDraft !== null;
    }
    buttonInk(color) {
        if (!color) {
            return null;
        }
        const red = parseInt(color.slice(1, 3), 16);
        const green = parseInt(color.slice(3, 5), 16);
        const blue = parseInt(color.slice(5, 7), 16);
        return red * 0.299 + green * 0.587 + blue * 0.114 > 150 ? '#161a20' : '#fff';
    }
    get searchResults() {
        return this.tree.search(this.scopes, this.searchQuery);
    }
    trackMatch(_index, match) {
        return match.entry;
    }
    get layout() {
        return this.floatingButton.layout;
    }
    get movingBall() {
        return this.floatingButton.movingBall;
    }
    updateViewport() {
        this.floatingButton.updateViewport();
    }
    startBallDrag(event) {
        this.floatingButton.startDrag(event);
    }
    togglePinned() {
        if (!this.activeTerminal) {
            this.notifications.info('Откройте терминал, чтобы использовать «Быстрые команды».');
            return;
        }
        if (this.busy || this.editing) {
            return;
        }
        if (this.pinned || this.managing) {
            this.close();
            return;
        }
        this.open();
        this.pinned = true;
    }
    open() {
        const terminal = this.activeTerminal;
        if (!terminal || this.expanded || this.busy || this.floatingButton.dragging) {
            return;
        }
        this.target = terminal;
        this.managing = false;
        this.editor = null;
        this.error = '';
        this.refreshScopes();
        const tab = this.app.activeTab;
        this.panelContext?.unsubscribe();
        this.panelContext = this.app.activeTabChange$.subscribe(() => this.close());
        this.watchPanelHover(this.panelContext);
        if (tab instanceof tabby_core_1.SplitTabComponent) {
            this.panelContext.add(tab.focusChanged$.subscribe(pane => {
                if (pane !== terminal) {
                    this.close();
                }
            }));
        }
    }
    watchPanelHover(context) {
        const onMove = (event) => {
            if (this.pinned || this.managing || this.floatingButton.dragging) {
                return;
            }
            const hit = document.elementFromPoint(event.clientX, event.clientY);
            if (this.dock && !this.dock.nativeElement.contains(hit)) {
                this.zone.run(() => this.leave());
            }
        };
        const onBlur = () => this.zone.run(() => this.leave());
        this.zone.runOutsideAngular(() => {
            document.addEventListener('mousemove', onMove, true);
            window.addEventListener('blur', onBlur);
        });
        context.add(() => {
            document.removeEventListener('mousemove', onMove, true);
            window.removeEventListener('blur', onBlur);
        });
    }
    close() {
        this.panelContext?.unsubscribe();
        this.target = null;
        this.managing = false;
        this.pinned = false;
        this.searchQuery = '';
        this.editor = null;
        this.appearanceDraft = null;
        this.editorOpener = undefined;
        this.error = '';
        this.endCommandDrag();
        this.floatingButton.cancelDrag();
    }
    ngOnDestroy() {
        this.close();
    }
    leave() {
        if (!this.managing && !this.pinned && !this.floatingButton.dragging) {
            this.close();
        }
    }
    finishManagement() {
        if (!this.pinned) {
            this.close();
            return;
        }
        this.managing = false;
        this.cancelEdit();
    }
    escape() {
        if (this.busy) {
            return;
        }
        if (this.editing) {
            this.cancelEdit();
        }
        else if (this.searchQuery) {
            this.searchQuery = '';
        }
        else {
            this.close();
        }
    }
    execute(command, scope) {
        const terminal = this.target;
        const session = terminal?.session;
        if (!terminal || terminal !== this.activeTerminal || !session?.open ||
            (scope.profileId !== null && terminal.profile?.id !== scope.profileId)) {
            this.error = 'Переключитесь на соответствующий открытый терминал и попробуйте снова.';
            return;
        }
        if (!(0, shortcutTree_1.isValidCommandText)(command.text)) {
            this.error = 'Введите однострочную команду для терминала.';
            return;
        }
        terminal.sendInput(`${command.text}${command.sendEnter !== false ? '\r' : ''}`);
        if (!this.pinned) {
            this.close();
        }
        terminal.emitFocused();
    }
    add(scope, parentPath, kind, event) {
        const entry = kind === 'group'
            ? { kind, title: '', entries: [] }
            : { kind, title: '', text: '', sendEnter: true };
        this.setEditor({ scope, parentPath, entry, deleting: false }, event);
    }
    edit(scope, parentPath, index, entry, deleting = false, event) {
        this.setEditor({ scope, parentPath, index, entry: { ...entry }, deleting }, event);
    }
    startMove(scope, parentPath, index, entry, event) {
        const currentEntries = this.tree.entriesAt(scope.entries, parentPath);
        const destinations = this.tree.groups(this.scopes).filter(group => group.entries !== currentEntries);
        this.setEditor({ scope, parentPath, index, entry, deleting: false, move: { destinations, selected: -1 } }, event);
    }
    hasMoveDestination(scope, path) {
        return path.length > 0 || this.scopes.length > 1 || scope.entries.some(entry => entry.kind === 'group');
    }
    setEditor(editor, event) {
        this.error = '';
        this.editorOpener = event?.currentTarget;
        this.editor = { ...editor, location: this.tree.location(editor.scope, editor.parentPath) };
    }
    cancelEdit() {
        const opener = this.editorOpener;
        this.editor = null;
        this.appearanceDraft = null;
        this.editorOpener = undefined;
        this.error = '';
        if (opener) {
            requestAnimationFrame(() => {
                if (this.managing && !this.editing) {
                    const target = opener.isConnected ? opener : this.doneButton?.nativeElement;
                    target?.focus({ preventScroll: true });
                }
            });
        }
    }
    editAppearance(event) {
        this.editorOpener = event.currentTarget;
        this.appearanceDraft = this.buttonAppearance;
        this.error = '';
    }
    resetAppearance() {
        this.appearanceDraft = { ...defaultAppearance };
    }
    async saveAppearance() {
        const draft = this.appearanceDraft;
        if (!draft || this.busy) {
            return;
        }
        if ((draft.color !== null && !hexColor.test(draft.color)) ||
            !Number.isFinite(draft.opacity) || draft.opacity < 0 || draft.opacity > 100) {
            this.error = 'Выберите цвет и непрозрачность от 0 до 100%.';
            return;
        }
        const settings = this.settings;
        const previousColor = settings.floatingButtonColor;
        const previousOpacity = settings.floatingButtonOpacity;
        settings.floatingButtonColor = draft.color;
        settings.floatingButtonOpacity = draft.opacity;
        await this.saveConfig(() => {
            if (this.settings === settings &&
                settings.floatingButtonColor === draft.color && settings.floatingButtonOpacity === draft.opacity) {
                settings.floatingButtonColor = previousColor;
                settings.floatingButtonOpacity = previousOpacity;
            }
        });
    }
    startCommandDrag(event, scope, parentPath, entries, index) {
        if (!this.managing || this.editing || this.busy || !event.dataTransfer) {
            event.preventDefault();
            return;
        }
        this.error = '';
        this.dragged = { scope, parentPath, entries, index };
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(commandDragType, 'command');
    }
    dragOver(event, entries, rowIndex) {
        const position = this.dropPosition(event, entries, rowIndex);
        this.dropTarget = position ?? null;
        if (!position || !event.dataTransfer) {
            return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }
    dragLeave(event, entries, rowIndex) {
        const target = event.currentTarget;
        if (this.dropTarget?.entries === entries && this.dropTarget.rowIndex === rowIndex &&
            !target.contains(event.relatedTarget)) {
            this.dropTarget = null;
        }
    }
    dropPosition(event, entries, rowIndex) {
        const drag = this.dragged;
        if (!drag) {
            return;
        }
        let after = false;
        if (rowIndex !== undefined) {
            const row = event.currentTarget.getBoundingClientRect();
            after = event.clientY >= row.top + row.height / 2;
        }
        const insertAt = rowIndex === undefined ? entries.length : rowIndex + Number(after);
        if (drag.entries === entries && (rowIndex === undefined || insertAt === drag.index || insertAt === drag.index + 1)) {
            return;
        }
        return { entries, rowIndex, after, insertAt };
    }
    endCommandDrag() {
        this.dragged = null;
        this.dropTarget = null;
    }
    async dropCommand(event, scope, path, entries, rowIndex) {
        const drag = this.dragged;
        const position = this.dropPosition(event, entries, rowIndex);
        if (!drag || !position || event.dataTransfer?.getData(commandDragType) !== 'command') {
            return;
        }
        event.preventDefault();
        this.endCommandDrag();
        if (!this.managing || !this.expanded || this.editing || this.busy) {
            return;
        }
        await this.moveCommand(drag, scope, path, position.insertAt);
    }
    async moveCommand(origin, scope, path, requestedIndex) {
        const changes = this.tree.move(origin, scope, path, requestedIndex);
        if (!changes) {
            this.error = 'Команда или группа не найдена. Начните перемещение заново.';
            return;
        }
        await this.persist(changes);
    }
    async save() {
        const editor = this.editor;
        if (!editor || this.busy) {
            return;
        }
        const { scope, parentPath, index, entry, deleting } = editor;
        if (editor.move && index !== undefined) {
            const target = editor.move.destinations[editor.move.selected];
            if (target) {
                await this.moveCommand({ scope, parentPath, index }, target.scope, target.parentPath);
            }
            return;
        }
        if (!deleting && (!entry.title.trim() || (entry.kind === 'command' &&
            !(0, shortcutTree_1.isValidCommandText)(entry.text)))) {
            this.error = entry.kind === 'group' ? 'Введите название группы.' : 'Введите название и однострочную команду.';
            return;
        }
        const updated = this.tree.edit(scope, parentPath, index, entry, deleting);
        if (!updated) {
            this.error = 'Исходная группа не найдена. Начните редактирование заново.';
            return;
        }
        await this.persist(new Map([[scope, updated]]));
    }
    async persist(changes) {
        const settings = this.settings;
        const previous = settings.scopes;
        for (const scope of changes.keys()) {
            if (previous.find(item => item.profileId === scope.profileId) !== scope.saved) {
                this.refreshScopes();
                this.cancelEdit();
                this.error = 'Список команд был изменён в другом месте. Попробуйте снова.';
                return;
            }
        }
        const updated = [...changes.values()];
        const next = [
            ...previous.filter(item => !updated.some(scope => scope.profileId === item.profileId)),
            ...updated.filter(scope => scope.entries.length),
        ];
        settings.scopes = next;
        await this.saveConfig(() => {
            if (this.settings === settings && (settings.scopes === next || (!next.length && !settings.scopes.length))) {
                settings.scopes = previous;
            }
        }, () => this.refreshScopes());
    }
    async saveConfig(rollback, onSaved) {
        this.busy = true;
        this.error = '';
        try {
            await this.config.save();
        }
        catch {
            this.zone.run(() => {
                this.busy = false;
                rollback();
                this.error = 'Не удалось сохранить конфигурацию Tabby. Попробуйте снова.';
            });
            return;
        }
        this.zone.run(() => {
            this.busy = false;
            this.cancelEdit();
            onSaved?.();
        });
    }
    refreshScopes() {
        this.scopes = (0, shortcutTree_1.visibleScopes)(this.settings.scopes, this.target?.profile);
    }
    trackScope(_index, scope) {
        return scope.profileId;
    }
};
__decorate([
    (0, core_1.ViewChild)('dock')
], QuickButtonsComponent.prototype, "dock", void 0);
__decorate([
    (0, core_1.ViewChild)('doneButton')
], QuickButtonsComponent.prototype, "doneButton", void 0);
__decorate([
    (0, core_1.ViewChild)('editorFocus')
], QuickButtonsComponent.prototype, "editorFocus", null);
__decorate([
    (0, core_1.HostListener)('window:resize'),
    (0, core_1.HostListener)('document:fullscreenchange')
], QuickButtonsComponent.prototype, "updateViewport", null);
QuickButtonsComponent = __decorate([
    (0, core_1.Component)({
        selector: 'tabby-quick-buttons',
        template: quickButtons_view_1.template,
        styles: [quickButtons_styles_1.styles],
    }),
    __param(0, (0, core_1.Inject)(tabby_core_1.AppService)),
    __param(1, (0, core_1.Inject)(tabby_core_1.ConfigService)),
    __param(2, (0, core_1.Inject)(tabby_core_1.NotificationsService)),
    __param(3, (0, core_1.Inject)(core_1.NgZone))
], QuickButtonsComponent);
exports.QuickButtonsComponent = QuickButtonsComponent;
