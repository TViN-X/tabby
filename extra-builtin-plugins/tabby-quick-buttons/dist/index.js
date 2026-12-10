"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@angular/common");
const core_1 = require("@angular/core");
const tabby_core_1 = require("tabby-core");
const rxjs_1 = require("rxjs");
const quickButtons_component_1 = require("./quickButtons.component");
class QuickButtonsConfigProvider extends tabby_core_1.ConfigProvider {
    defaults = {
        quickButtons: { scopes: [], floatingButtonColor: null, floatingButtonOpacity: 100 },
    };
}
let QuickButtonsToolbar = class QuickButtonsToolbar extends tabby_core_1.ToolbarButtonProvider {
    opened = new rxjs_1.Subject();
    provide() {
        return [{
                title: 'Быстрые команды',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 7 5 5-5 5m8 0h7"/></svg>',
                click: () => this.opened.next(),
            }];
    }
};
QuickButtonsToolbar = __decorate([
    (0, core_1.Injectable)()
], QuickButtonsToolbar);
function mountQuickButtons(app, injector, document, toolbar) {
    let component;
    return () => {
        if (component) {
            return;
        }
        const host = document.createElement('tabby-quick-buttons');
        document.body.append(host);
        component = (0, core_1.createComponent)(quickButtons_component_1.QuickButtonsComponent, { environmentInjector: injector, hostElement: host });
        app.attachView(component.hostView);
        const instance = component.instance;
        const launch = toolbar.opened.subscribe(() => instance.togglePinned());
        component.onDestroy(() => {
            launch.unsubscribe();
            host.remove();
        });
    };
}
let QuickButtonsPlugin = class QuickButtonsPlugin {
};
QuickButtonsPlugin = __decorate([
    (0, core_1.NgModule)({
        imports: [common_1.CommonModule],
        declarations: [quickButtons_component_1.QuickButtonsComponent],
        providers: [
            { provide: tabby_core_1.ConfigProvider, useClass: QuickButtonsConfigProvider, multi: true },
            QuickButtonsToolbar,
            { provide: tabby_core_1.ToolbarButtonProvider, useExisting: QuickButtonsToolbar, multi: true },
            {
                provide: core_1.APP_BOOTSTRAP_LISTENER,
                useFactory: mountQuickButtons,
                deps: [core_1.ApplicationRef, core_1.EnvironmentInjector, common_1.DOCUMENT, QuickButtonsToolbar],
                multi: true,
            },
        ],
    })
], QuickButtonsPlugin);
exports.default = QuickButtonsPlugin;
