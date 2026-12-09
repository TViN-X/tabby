"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsToggleComponent = void 0;
const core_1 = require("@angular/core");
/** Let Tabby supply the theme, geometry and pointer behavior of its standard settings toggle. */
let SettingsToggleComponent = class SettingsToggleComponent {
    constructor() {
        this.model = false;
        this.changed = () => { };
    }
    change() {
        this.model = !this.model;
        this.changed(this.model);
    }
};
exports.SettingsToggleComponent = SettingsToggleComponent;
exports.SettingsToggleComponent = SettingsToggleComponent = __decorate([
    (0, core_1.Component)({
        selector: 'trd-settings-toggle',
        standalone: false,
        template: '<toggle [model]="model" (click)="change()"></toggle>',
    })
], SettingsToggleComponent);
