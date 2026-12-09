import { Injectable, Injector } from '@angular/core'
import { ConfigService, LocaleService, LogService, Logger } from 'tabby-core'

const RU_TRANSLATIONS: Record<string, string> = {
    // tabby-better-sidebar-miller
    'Connections': 'Подключения',
    'Sessions': 'Сессии',
    'Active sessions': 'Активные сессии',
    'Active tunnels': 'Активные туннели',
    'Tunnels': 'Туннели',
    'Favorites': 'Избранное',
    'Recent': 'Недавние',
    'All': 'Все',
    'Active': 'Активные',
    'Filter...': 'Фильтр...',
    'Search...': 'Поиск...',
    'New group': 'Новая группа',
    'New profile': 'Новый профиль',
    'Edit': 'Редактировать',
    'Duplicate': 'Дублировать',
    'Rename': 'Переименовать',
    'Delete': 'Удалить',
    'Connect': 'Подключиться',
    'Connected': 'Подключено',
    'Disconnected': 'Отключено',
    'No session': 'Нет сессии',
    'Open SFTP': 'Открыть SFTP',
    'Open the SFTP of this session': 'Открыть SFTP этой сессии',
    'Snippets': 'Сниппеты',
    'Notes': 'Заметки',
    'Tags': 'Теги',
    'Icon': 'Иконка',
    'Pin': 'Закрепить',
    'Unpin': 'Открепить',
    'Ungrouped': 'Без группы',
    'Better Sidebar': 'Улучшенный сайдбар',

    // tabby-server-stats
    'Server Stats': 'Статистика сервера',
    'CPU': 'ЦП',
    'RAM': 'ОЗУ',
    'Disk': 'Диск',
    'Network': 'Сеть',
    'Uptime': 'Аптайм',
    'Load': 'Нагрузка',
    'Refresh interval': 'Интервал обновления',
    'Enabled': 'Включено',
    'Custom metrics': 'Пользовательские метрики',

    // tabby-highlight
    'Highlight': 'Подсветка',
    'Add rule': 'Добавить правило',
    'Pattern': 'Шаблон',
    'Color': 'Цвет',
    'Background': 'Фон',
    'Case sensitive': 'Учитывать регистр',
    'Regular expression': 'Регулярное выражение',

    // tabby-rdp
    'Remote Desktop': 'Удалённый рабочий стол (RDP)',
    'Host': 'Хост',
    'Port': 'Порт',
    'Username': 'Имя пользователя',
    'Password': 'Пароль',
    'Domain': 'Домен',
    'Resolution': 'Разрешение',
    'Fullscreen': 'На весь экран',
}

@Injectable({ providedIn: 'root' })
export class PluginI18nService {
    private logger: Logger
    private initialized = false

    constructor (
        private config: ConfigService,
        private injector: Injector,
        logService: LogService,
    ) {
        this.logger = logService.create('plugin-i18n')
    }

    init (): void {
        if (this.initialized) {
            return
        }
        this.initialized = true

        try {
            const localeService = this.injector.get(LocaleService, null as any)
            if (!localeService) {
                return
            }
            this.applyIfRussian(localeService, this.config.store?.language || localeService.getLocale())
            ;(localeService as any).localeChanged$?.subscribe((lang: string) => {
                this.applyIfRussian(localeService, lang)
            })
        } catch (err) {
            this.logger.warn('PluginI18nService init error:', err)
        }
    }

    private applyIfRussian (localeService: any, lang?: string): void {
        if (!lang || !lang.startsWith('ru')) {
            return
        }
        const translate = localeService.translate
        if (translate && typeof translate.setTranslation === 'function') {
            translate.setTranslation(lang, RU_TRANSLATIONS, true)
            if (lang !== 'ru-RU') {
                translate.setTranslation('ru-RU', RU_TRANSLATIONS, true)
            }
        }
    }
}
