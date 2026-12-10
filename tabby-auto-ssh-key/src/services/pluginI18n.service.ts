import { Injectable, Injector } from '@angular/core'
import { ConfigService, LocaleService, LogService, Logger } from 'tabby-core'

const RU_TRANSLATIONS: Record<string, string> = {
    // Vault unlock modal
    'Vault is locked': 'Хранилище закрыто',
    'Do not remember': 'Не запоминать',
    'Remember for {time} while Tabby is open': 'Запомнить на {time}, пока Tabby открыт',
    'The master passphrase is kept in memory only. Closing Tabby requires unlocking the vault again.': 'Мастер-пароль хранится только в памяти. При закрытии Tabby хранилище придётся разблокировать снова.',
    'Master passphrase': 'Мастер-пароль',

    // tabby-better-sidebar-miller (tree, context menu, SFTP, settings)
    'Connections': 'Подключения',
    'Sessions': 'Сессии',
    'Active sessions': 'Активные сессии',
    'Active tunnels': 'Активные туннели',
    'Tunnels': 'Туннели',
    'Favorites': 'Избранное',
    'Recent': 'Недавние',
    'Recently launched': 'Недавно запущенные',
    'All': 'Все',
    'Active': 'Активные',
    'Only the profiles with an open tab': 'Только профили с открытой вкладкой',
    'Filter...': 'Фильтр...',
    'Filter (Ctrl+F)': 'Фильтр (Ctrl+F)',
    'Search...': 'Поиск...',
    'New workspace': 'Новое рабочее пространство',
    'New group': 'Новая группа',
    'New folder...': 'Новая папка...',
    'New profile': 'Новый профиль',
    'New profile...': 'Новый профиль...',
    'Launch the session': 'Запустить сессию',
    'Launch all sessions': 'Запустить все сессии',
    'Edit': 'Редактировать',
    'Edit...': 'Редактировать...',
    'Duplicate': 'Дублировать',
    'Manage': 'Управление',
    'More': 'Ещё',
    'Rename': 'Переименовать',
    'Rename...': 'Переименовать...',
    'Delete': 'Удалить',
    'Change the icon...': 'Изменить иконку...',
    'Add a note...': 'Добавить заметку...',
    'Edit the note...': 'Редактировать заметку...',
    'Edit tags...': 'Изменить теги...',
    'Add to favorites': 'Добавить в избранное',
    'Remove from favorites': 'Удалить из избранного',
    'Snippets...': 'Сниппеты...',
    'Profile tunnels...': 'Туннели профиля...',
    'Hide in this workspace': 'Скрыть в этом пространстве',
    'Hidden items in this workspace': 'Скрытые элементы в этом пространстве',
    'No hidden items in this workspace.': 'В этом пространстве нет скрытых элементов.',
    'Show again': 'Показать снова',
    'Copy the structure (JSON)': 'Копировать структуру (JSON)',
    'Copy without credentials': 'Копировать без учётных данных',
    'Paste the folder': 'Вставить папку',
    'Move the selection here ({count})': 'Переместить выбранное сюда ({count})',
    'Collapse all': 'Свернуть все',
    'Expand all': 'Развернуть все',
    'Connect': 'Подключиться',
    'Connected': 'Подключено',
    'Disconnected': 'Отключено',
    'No session': 'Нет сессии',
    'No open session in this view.': 'Нет открытых сессий в этом представлении.',
    'Go to the session': 'Перейти к сессии',
    'Open SFTP': 'Открыть SFTP',
    'Open the SFTP of this session': 'Открыть SFTP этой сессии',
    'Profiles': 'Профили',
    'SFTP of the active session': 'SFTP активной сессии',
    'Hide the SFTP panel': 'Скрыть панель SFTP',
    'Waiting for an active SSH session.': 'Ожидание активной SSH-сессии.',
    'Open an SSH profile — the panel will follow the selected tab.': 'Откройте SSH-профиль — панель автоматически переключится на него.',
    'Frozen view — click to follow focus again': 'Вид закреплён — нажмите, чтобы снова следовать за активной вкладкой',
    'Freeze view on this session': 'Закрепить вид на этой сессии',
    'Refresh': 'Обновить',
    'Filter the list': 'Фильтровать список',
    'Clear the filter': 'Очистить фильтр',
    'New remote folder': 'Новая папка на сервере',
    'Send files to the server': 'Отправить файлы на сервер',
    'Send a folder to the server': 'Отправить папку на сервер',
    'Go up one level': 'На уровень выше',
    'Create a folder': 'Создать папку',
    'Create a file': 'Создать файл',
    'Paste': 'Вставить',
    'Display settings': 'Настройки отображения',
    'Columns': 'Столбцы',
    'Sort by': 'Сортировка',
    'Sort by this column': 'Сортировать по этому столбцу',
    'Name': 'Имя',
    'Favorite folders': 'Избранные папки',
    'Add the current folder': 'Добавить текущую папку',
    'Remove the current folder': 'Удалить текущую папку',
    'Connecting...': 'Подключение...',
    'Loading...': 'Загрузка...',
    'This folder is empty.': 'Эта папка пуста.',
    'No file matches the filter.': 'Нет файлов, подходящих под фильтр.',
    'Snippets': 'Сниппеты',
    'Notes': 'Заметки',
    'Tags': 'Теги',
    'Icon': 'Иконка',
    'Choose an icon': 'Выберите иконку',
    'Remove the icon': 'Удалить иконку',
    'Right-click an icon: "Add to favorites"': 'ПКМ по иконке: «Добавить в избранное»',
    'Recently used': 'Недавно использованные',
    'Search (e.g. server, folder, star...)': 'Поиск (например: server, folder, star...)',
    'Light variant': 'Светлый вариант',
    'Dark variant': 'Тёмный вариант',
    'Default variant': 'Обычный вариант',
    'Import from an SVG...': 'Импортировать из SVG...',
    'Apply the SVG': 'Применить SVG',
    'Note: {name}': 'Заметка: {name}',
    'Restart commands, maintenance reminders, ticket numbers…': 'Команды перезапуска, напоминания, номера тикетов…',
    'Clearing the field removes the note.': 'Очистка поля удаляет заметку.',
    'Pin': 'Закрепить',
    'Unpin': 'Открепить',
    'Ungrouped': 'Без группы',
    'Close': 'Закрыть',
    'Cancel': 'Отмена',
    'Save': 'Сохранить',
    'Better Sidebar': 'Улучшенный сайдбар',
    'SFTP view': 'Панель SFTP',
    'The SFTP tab of the sidebar and its panel.': 'Вкладка и панель SFTP в боковой панели.',
    'Position': 'Расположение',
    'Right side panel': 'Правая боковая панель',
    'Remote file editor': 'Редактор удалённых файлов',
    'Program opened on double-click. Empty, Windows decides.': 'Программа при двойном клике. Если пусто — выбирает Windows.',
    'Browse...': 'Обзор...',
    'Erase': 'Очистить',
    'Drag a folder out to Explorer': 'Перетаскивание папки в Проводник',
    'Beyond 25 files or 20 MB, confirmation is asked.': 'При > 25 файлов или 20 МБ запрашивается подтверждение.',
    'Automatic refresh, in seconds': 'Автообновление, в секундах',
    '0 disables; every cycle re-reads the folder.': '0 — отключено; каждый цикл перечитывает папку.',
    'Return to Profiles when no SSH session is open any more': 'Возвращаться к профилям, когда нет открытых SSH-сессий',
    'Waits for the grace period of the displayed session to end.': 'Ожидает завершения льготного периода отображаемой сессии.',
    'Deletion: button activated by Enter': 'Удаление: кнопка по умолчанию (Enter)',
    'Cancel: the safe answer (default)': 'Отмена: безопасный вариант (по умолчанию)',
    'Date format': 'Формат даты',
    'Date column and tooltip of the SFTP listing.': 'Столбец даты и подсказка в списке SFTP.',
    "Follow Tabby's language": 'Как в языке Tabby',
    'Transfer manager': 'Менеджер передач',
    'Panel shown at the bottom of the sidebar.': 'Панель внизу боковой панели.',
    'Show tags on terminal tabs': 'Показывать теги на вкладках терминала',
    'Display all server tags beside terminal tab titles.': 'Отображать теги серверов рядом с заголовками вкладок.',
    'Hide imported SSH folder': 'Скрыть импортированную папку SSH',
    'Hide connections imported from .ssh/config in the sidebar.': 'Скрывать подключения, импортированные из .ssh/config, в боковой панели.',
    'Switch terminal tabs with workspace': 'Переключать вкладки терминала вместе с пространством',

    // tabby-server-stats
    'Server Stats': 'Статистика сервера',
    'Show Server Stats': 'Показать статистику сервера',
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
    'Disable Highlight': 'Отключить подсветку',
    'Disable Replace': 'Отключить замену',
    'Profile name': 'Имя профиля',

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
            this.registerRussian(localeService)
            this.applyIfRussian(localeService, this.config.store?.language || localeService.getLocale())
            ;(localeService as any).localeChanged$?.subscribe((lang: string) => {
                this.registerRussian(localeService)
                this.applyIfRussian(localeService, lang)
            })
        } catch (err) {
            this.logger.warn('PluginI18nService init error:', err)
        }
    }

    private registerRussian (localeService: any): void {
        const translate = localeService.translate
        if (translate && typeof translate.setTranslation === 'function') {
            translate.setTranslation('ru-RU', RU_TRANSLATIONS, true)
            translate.setTranslation('ru', RU_TRANSLATIONS, true)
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
