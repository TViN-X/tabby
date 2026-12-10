"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FloatingButton = void 0;
const ballSize = 52;
const edge = 8;
const positionKey = 'tabby-quick-buttons.floating-position';
class FloatingButton {
    onMoveEnd;
    onSaveError;
    movingBall = false;
    ballPosition = this.loadBallPosition();
    ballDrag = null;
    viewport = { width: window.innerWidth, height: window.innerHeight };
    constructor(onMoveEnd, onSaveError) {
        this.onMoveEnd = onMoveEnd;
        this.onSaveError = onSaveError;
    }
    get dragging() {
        return this.ballDrag !== null;
    }
    get layout() {
        const { width, height } = this.viewport;
        const x = this.clamp(this.ballPosition?.x ?? width - ballSize - 24, width - ballSize - edge);
        const y = this.clampBallY(this.ballPosition?.y ?? height - ballSize - 16);
        const below = y + ballSize / 2 < height / 2;
        const anchorRight = x + ballSize / 2 >= width / 2;
        const panelWidth = Math.min(380, anchorRight ? x + ballSize - edge : width - x - edge);
        const panelHeight = (below ? height - y : y + ballSize) - edge;
        return { x, y, panelWidth, panelHeight, panelOffset: anchorRight ? ballSize - panelWidth : 0, below, anchorRight };
    }
    updateViewport() {
        this.viewport = { width: window.innerWidth, height: window.innerHeight };
    }
    clamp(value, limit) {
        return Math.max(edge, Math.min(value, limit));
    }
    clampBallY(value) {
        const terminalArea = document.querySelector('app-root .content.main > .content');
        const top = terminalArea?.getBoundingClientRect().top ?? edge;
        const bottom = Math.max(edge, this.viewport.height - ballSize - edge);
        return Math.min(bottom, Math.max(edge, top, value));
    }
    loadBallPosition() {
        try {
            const position = JSON.parse(window.localStorage.getItem(positionKey) ?? 'null');
            return Number.isFinite(position?.x) && Number.isFinite(position?.y) ? position : null;
        }
        catch {
            return null;
        }
    }
    startDrag(event) {
        if (event.button !== 0 || !event.isPrimary) {
            return;
        }
        event.preventDefault();
        this.finishBallDrag();
        this.updateViewport();
        const { x, y } = this.layout;
        const handle = event.currentTarget;
        const onMove = (move) => this.moveBall(move);
        const onEnd = (end) => this.finishBallDrag(end);
        const onBlur = () => this.finishBallDrag();
        this.ballDrag = {
            pointerId: event.pointerId,
            handle,
            pointer: { x: event.clientX, y: event.clientY },
            origin: { x, y },
            removeListeners: () => {
                window.removeEventListener('pointermove', onMove, true);
                window.removeEventListener('pointerup', onEnd, true);
                window.removeEventListener('pointercancel', onEnd, true);
                window.removeEventListener('blur', onBlur);
            },
        };
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onEnd, true);
        window.addEventListener('pointercancel', onEnd, true);
        window.addEventListener('blur', onBlur);
        try {
            handle.setPointerCapture(event.pointerId);
        }
        catch (error) {
            if (!(error instanceof DOMException) || error.name !== 'NotFoundError') {
                throw error;
            }
        }
    }
    moveBall(event) {
        const drag = this.ballDrag;
        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }
        if ((event.buttons & 1) === 0) {
            this.finishBallDrag(event);
            return;
        }
        this.updateBallPosition(event, drag);
    }
    updateBallPosition(event, drag) {
        const dx = event.clientX - drag.pointer.x;
        const dy = event.clientY - drag.pointer.y;
        if (!this.movingBall && Math.hypot(dx, dy) < 5) {
            return;
        }
        this.movingBall = true;
        this.ballPosition = {
            x: this.clamp(drag.origin.x + dx, this.viewport.width - ballSize - edge),
            y: this.clampBallY(drag.origin.y + dy),
        };
    }
    finishBallDrag(event) {
        const drag = this.ballDrag;
        if (!drag || (event && drag.pointerId !== event.pointerId)) {
            return;
        }
        if (event?.type === 'pointerup') {
            this.updateBallPosition(event, drag);
        }
        this.releaseBallDrag(drag);
        if (!this.movingBall) {
            return;
        }
        this.movingBall = false;
        this.onMoveEnd();
        try {
            window.localStorage.setItem(positionKey, JSON.stringify(this.ballPosition));
        }
        catch {
            this.onSaveError();
        }
    }
    cancelDrag() {
        if (this.ballDrag) {
            this.releaseBallDrag(this.ballDrag);
        }
        this.movingBall = false;
    }
    releaseBallDrag(drag) {
        this.ballDrag = null;
        drag.removeListeners();
        if (drag.handle.hasPointerCapture(drag.pointerId)) {
            drag.handle.releasePointerCapture(drag.pointerId);
        }
    }
}
exports.FloatingButton = FloatingButton;
