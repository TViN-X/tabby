import { Injectable, NgZone } from '@angular/core'
import { AppService, LogService, Logger } from 'tabby-core'

const STORAGE_KEY = 'tabbyForkSidebarCollapsed'
const STYLE_ID = 'tabby-fork-sidebar-collapse-styles'

@Injectable({ providedIn: 'root' })
export class SidebarCollapseService {
    private logger: Logger
    private initialized = false
    private started = false
    private collapsed = false
    private hoverTimer: any = null
    private observer: MutationObserver | null = null

    constructor (
        private app: AppService,
        private zone: NgZone,
        logService: LogService,
    ) {
        this.logger = logService.create('sidebar-collapse')
        try {
            this.collapsed = window.localStorage.getItem(STORAGE_KEY) === '1'
        } catch {
            this.collapsed = false
        }
    }

    init (): void {
        if (this.initialized || typeof document === 'undefined') {
            return
        }
        this.initialized = true

        this.app.ready$.subscribe(() => this.start())
        if (document.querySelector('sidebar-plus-tree')) {
            setTimeout(() => this.start(), 0)
        }
    }

    private start (): void {
        if (this.started || typeof document === 'undefined') {
            return
        }
        this.started = true

        this.zone.runOutsideAngular(() => {
            try {
                this.injectStyles()
                this.applyState()

                this.observer = new MutationObserver(() => {
                    this.ensureButton()
                    this.applyState()
                })
                this.observer.observe(document.body, { childList: true, subtree: true })
                this.ensureButton()
            } catch (err) {
                this.logger.error('SidebarCollapseService start error:', err)
            }
        })
    }

    private injectStyles (): void {
        if (document.getElementById(STYLE_ID)) {
            return
        }
        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = `
            sidebar-plus-tree.tabby-sidebar-collapsed {
                width: 32px !important;
                min-width: 32px !important;
                max-width: 32px !important;
                overflow: hidden !important;
                position: relative !important;
                transition: width 0.16s ease, min-width 0.16s ease !important;
            }
            sidebar-plus-tree.tabby-sidebar-collapsed > *:not(.tabby-sidebar-collapse-bar) {
                opacity: 0 !important;
                pointer-events: none !important;
            }
            sidebar-plus-tree.tabby-sidebar-collapsed.tabby-sidebar-hover-open {
                width: 280px !important;
                min-width: 280px !important;
                max-width: 280px !important;
                z-index: 1050 !important;
                box-shadow: 4px 0 18px rgba(0, 0, 0, 0.45) !important;
            }
            sidebar-plus-tree.tabby-sidebar-collapsed.tabby-sidebar-hover-open > *:not(.tabby-sidebar-collapse-bar) {
                opacity: 1 !important;
                pointer-events: auto !important;
            }
            .tabby-sidebar-collapse-bar {
                display: flex;
                align-items: center;
                justify-content: flex-end;
                padding: 4px 6px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            }
            sidebar-plus-tree.tabby-sidebar-collapsed:not(.tabby-sidebar-hover-open) .tabby-sidebar-collapse-bar {
                justify-content: center;
                padding: 6px 2px;
            }
            .tabby-sidebar-collapse-btn {
                background: transparent;
                border: none;
                color: inherit;
                opacity: 0.7;
                cursor: pointer;
                padding: 2px 6px;
                border-radius: 4px;
                font-size: 12px;
                line-height: 16px;
            }
            .tabby-sidebar-collapse-btn:hover {
                opacity: 1;
                background: rgba(255, 255, 255, 0.08);
            }
            sidebar-plus-sftp-dock {
                padding-top: 38px !important;
            }
        `
        document.head.appendChild(style)
    }

    private ensureButton (): void {
        const tree = document.querySelector('sidebar-plus-tree') as HTMLElement | null
        if (!tree) {
            return
        }

        if (!tree.dataset.tabbyCollapseBound) {
            tree.dataset.tabbyCollapseBound = '1'
            tree.addEventListener('mouseenter', () => {
                if (!this.collapsed) return
                if (this.hoverTimer) {
                    clearTimeout(this.hoverTimer)
                    this.hoverTimer = null
                }
                tree.classList.add('tabby-sidebar-hover-open')
            })
            tree.addEventListener('mouseleave', () => {
                if (!this.collapsed) return
                if (this.hoverTimer) {
                    clearTimeout(this.hoverTimer)
                }
                this.hoverTimer = setTimeout(() => {
                    tree.classList.remove('tabby-sidebar-hover-open')
                }, 180)
            })
        }

        if (tree.querySelector('.tabby-sidebar-collapse-bar')) {
            return
        }

        const bar = document.createElement('div')
        bar.className = 'tabby-sidebar-collapse-bar'

        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'tabby-sidebar-collapse-btn'
        btn.title = 'Свернуть / закрепить сайдбар'
        btn.innerHTML = '<i class="fas fa-angles-left"></i>'
        btn.addEventListener('click', e => {
            e.preventDefault()
            e.stopPropagation()
            this.collapsed = !this.collapsed
            try {
                window.localStorage.setItem(STORAGE_KEY, this.collapsed ? '1' : '0')
            } catch {
                // ignore
            }
            this.applyState()
        })

        bar.appendChild(btn)
        tree.prepend(bar)
    }

    private applyState (): void {
        const tree = document.querySelector('sidebar-plus-tree') as HTMLElement | null
        if (!tree) {
            return
        }
        tree.classList.toggle('tabby-sidebar-collapsed', this.collapsed)
        if (!this.collapsed) {
            tree.classList.remove('tabby-sidebar-hover-open')
        }
        const icon = tree.querySelector('.tabby-sidebar-collapse-btn i')
        if (icon) {
            icon.className = this.collapsed ? 'fas fa-angles-right' : 'fas fa-angles-left'
        }
    }
}
