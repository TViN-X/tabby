"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeskTriggerDecorator = void 0;
const core_1 = require("@angular/core");
const tabby_terminal_1 = require("tabby-terminal");
const desktop_service_1 = require("./desktop.service");
const targets_1 = require("./targets");
const deskScript_1 = require("./deskScript");
const probe_1 = require("./probe");
/** Strips `desk` requests (and probes, see probe.ts) out of a session's output and reports them. */
class DeskTrigger extends tabby_terminal_1.SessionMiddleware {
    constructor(known, onDesk, onProbe) {
        super();
        this.onDesk = onDesk;
        this.onProbe = onProbe;
        this.requests = new deskScript_1.DeskRequests(known);
    }
    feedFromSession(data) {
        // Tabby's OSC processor runs first and passes unknown OSCs through whole, so each request
        // arrives complete within one chunk.
        const { output, desk, probes } = this.requests.take(data);
        probes.forEach(id => this.onProbe(id));
        if (desk) {
            setTimeout(() => this.onDesk(desk));
        }
        if (output.length) {
            super.feedFromSession(output);
        }
    }
}
/** Listens for `desk` in every terminal (SSH tabs and local terminals running ssh). */
let DeskTriggerDecorator = class DeskTriggerDecorator extends tabby_terminal_1.TerminalDecorator {
    constructor(desktop, zone) {
        super();
        this.desktop = desktop;
        this.zone = zone;
    }
    attach(terminal) {
        const install = () => {
            // Only requests with a key a host gave get this far, one in a while (see DeskRequests); the service checks
            // the rest, the `desk` setting included.
            terminal.session?.middleware.push(new DeskTrigger(key => this.desktop.knowsDeskKey(key), request => this.zone.run(() => {
                const pane = (0, targets_1.desktopPaneOf)(terminal);
                if (pane) {
                    this.desktop.openConsole(pane, request);
                }
            }), id => (0, probe_1.probeArrived)(id, terminal)));
        };
        install();
        this.subscribeUntilDetached(terminal, terminal.sessionChanged$.subscribe(() => install()));
    }
};
exports.DeskTriggerDecorator = DeskTriggerDecorator;
exports.DeskTriggerDecorator = DeskTriggerDecorator = __decorate([
    (0, core_1.Injectable)(),
    __metadata("design:paramtypes", [desktop_service_1.RemoteDesktopService, core_1.NgZone])
], DeskTriggerDecorator);
