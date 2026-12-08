/**
 * Browser half of the Skill Search panel.
 *
 * Contributes one page type to the LEFT sidebar's global panel list (the
 * `sidebar.panellist` entry renders the icon, the keyed `main` seat renders the
 * page) and keeps the same page available as a right Sidebar tab. The page is a
 * keyword search over the ClawHub mirror and GitHub (through the host half's
 * same-origin route), a card list with name, source, description and download
 * count, an expandable detail area, and a one-click "install" action that
 * downloads the skill into the per-user skills directory through the host
 * half's same-origin route (the card then shows an installed state).
 */
window.__ModuleLoader__.load({
  id: 'dsh-findskills',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const PACKAGE_NAME = 'dsh-findskills'
    const TAB_KIND = 'skill-search'
    /** Body and title seats dispatch on the tab type's registration identity. */
    const TAB_ID = PACKAGE_NAME
    const NAMESPACE = 'skillSearch'
    /** Left sidebar panel identity: `sidebar.panellist` entry id and `main` key. */
    const PANEL_ID = 'skill-search'
    /** Order among the left sidebar's global panels (plugins=0, schedules=10). */
    const PANEL_ORDER = 20
    /** Must match the host half's registered route. */
    const SEARCH_ROUTE = '/dsh-skill-search/search'
    /** Must match the host half's registered install route. */
    const INSTALL_ROUTE = '/dsh-skill-search/install'
    const SEARCH_DEBOUNCE_MS = 380
    const NOTICE_TIMEOUT_MS = 5000
    /** After this long a pending install gets a "still working" notice. */
    const INSTALL_PENDING_MS = 10000
    /** After this long the panel stops waiting; the host may still finish. */
    const INSTALL_CLIENT_TIMEOUT_MS = 360000
    /** Installed skill ids survive panel remounts under this localStorage key. */
    const INSTALLED_STORAGE_KEY = 'dsh.skill-search.v1.installed'
    /** Must match the host half's installed-list route (added in a later build). */
    const INSTALLED_ROUTE = '/dsh-skill-search/installed'
    /** Right Sidebar layouts persist under this localStorage prefix. */
    const LAYOUT_KEY_PREFIX = 'dsh.sidebar-right.v1.'

    const zh = {
      'type.label': '技能搜索',
      'guide.title': '技能搜索',
      'guide.description': '搜索 ClawHub 与 GitHub 上的技能',
      'panel.aria': '技能搜索面板',
      'search.aria': '技能关键词',
      'search.placeholder': '输入关键词，搜索 ClawHub 与 GitHub 上的技能',
      'search.action': '搜索',
      'search.emptyHint': '请先输入关键词，再点搜索；其实边输入就会边自动搜索。',
      'filter.aria': '按来源筛选',
      'filter.all': '全部',
      'source.clawhub': 'ClawHub',
      'source.github': 'GitHub',
      'status.idle': '输入关键词后，这里列出可用的技能。',
      'status.loading': '正在搜索…',
      'status.count': '找到 {count} 个技能',
      'status.empty': '没有匹配的技能，换个关键词试试。',
      'status.error': '搜索失败：{message}',
      'status.routeInvalid': '搜索接口地址无效。',
      'status.retry': '重试',
      'source.unavailable': '{source} 暂时不可用。',
      'card.downloads': '下载量',
      'card.unknown': '—',
      'card.unknownTitle': '该来源未提供下载量',
      'card.starsTitle': 'GitHub 以星标数近似下载量',
      'card.description': '描述',
      'card.noDescription': '暂无描述',
      'card.name': '名称',
      'card.source': '来源',
      'card.author': '作者',
      'card.version': '版本',
      'card.updated': '更新时间',
      'card.tags': '标签',
      'card.install': '安装',
      'card.installing': '安装中…',
      'card.installed': '已安装',
      'card.installRetry': '安装失败，重试',
      'notice.installed': '已安装「{name}」到 {dir}。新开会话后它就会出现在可用技能列表里。',
      'notice.installedDeps': '「{name}」已安装，依赖库也一并装好了。',
      'notice.installedDepsFailed': '「{name}」已安装，但依赖库安装失败：{message}',
      'notice.installTimeout': '安装超过 {minutes} 分钟还没完成，已停止等待；技能可能仍在后台安装，重新打开面板即可看到结果。',
      'notice.installPending': '正在安装「{name}」，依赖较多时可能需要几分钟，请稍候…',
      'notice.installRouteMissing': '安装接口不可用（HTTP {status}）。如果刚更新过插件，请重启应用后再试。',
      'notice.depsMissing': '「{name}」已装好，但本机找不到 {manager}，依赖库未自动安装。装好 {manager} 后可在技能目录里手动执行安装。',
      'notice.depsTimeout': '「{name}」已装好，但依赖安装超时，可稍后在技能目录里手动执行安装。',
      'notice.installFailed': '安装「{name}」失败：{message}',
      'notice.alreadyInstalled': '「{name}」已经安装过了。',
      'card.expand': '展开详情',
      'card.collapse': '收起详情',
      'panel.label': '技能搜索',
    }

    const en = {
      'type.label': 'Skill Search',
      'guide.title': 'Skill Search',
      'guide.description': 'Search for skills on ClawHub and GitHub',
      'panel.aria': 'Skill search panel',
      'search.aria': 'Skill keyword',
      'search.placeholder': 'Search skills on ClawHub and GitHub',
      'search.action': 'Search',
      'search.emptyHint': 'Type a keyword first, or just keep typing — search runs automatically.',
      'filter.aria': 'Filter by source',
      'filter.all': 'All',
      'source.clawhub': 'ClawHub',
      'source.github': 'GitHub',
      'status.idle': 'Enter a keyword to list matching skills here.',
      'status.loading': 'Searching…',
      'status.count': 'Found {count} skills',
      'status.empty': 'No matching skills; try another keyword.',
      'status.error': 'Search failed: {message}',
      'status.routeInvalid': 'The search route address is invalid.',
      'status.retry': 'Retry',
      'source.unavailable': '{source} is temporarily unavailable.',
      'card.downloads': 'Downloads',
      'card.unknown': '—',
      'card.unknownTitle': 'This source publishes no download count',
      'card.starsTitle': 'GitHub counts stand in for downloads here',
      'card.description': 'Description',
      'card.noDescription': 'No description',
      'card.name': 'Name',
      'card.source': 'Source',
      'card.author': 'Author',
      'card.version': 'Version',
      'card.updated': 'Updated',
      'card.tags': 'Tags',
      'card.install': 'Install',
      'card.installing': 'Installing…',
      'card.installed': 'Installed',
      'card.installRetry': 'Failed, retry',
      'notice.installed': 'Installed “{name}” into {dir}. It will appear in the skills list in a new session.',
      'notice.installedDeps': '“{name}” installed, dependencies installed too.',
      'notice.installedDepsFailed': '“{name}” installed, but dependencies failed: {message}',
      'notice.installTimeout': 'Install has not finished after {minutes} minutes; stopped waiting. The skill may still be installing in the background — reopen the panel to see the result.',
      'notice.installPending': 'Installing “{name}”… dependencies may take a few minutes.',
      'notice.installRouteMissing': 'The install route is unavailable (HTTP {status}). If the plugin was just updated, restart the app and try again.',
      'notice.depsMissing': '“{name}” is installed, but {manager} was not found on this machine, so dependencies were not installed. Install {manager} and rerun the install in the skill folder.',
      'notice.depsTimeout': '“{name}” is installed, but dependency install timed out. You can rerun it manually in the skill folder.',
      'notice.installFailed': 'Failed to install “{name}”: {message}',
      'notice.alreadyInstalled': '“{name}” is already installed.',
      'card.expand': 'Show details',
      'card.collapse': 'Hide details',
      'panel.label': 'Skill Search',
    }

    const css = `
.dsh-skill-search{display:flex;flex-direction:column;gap:10px;min-height:100%;max-height:100%;overflow-y:auto;box-sizing:border-box;padding:12px;font-size:var(--dsw-font-xs-13,13px);line-height:1.5;color:var(--dsw-alias-label-primary)}
.dsh-skill-search::-webkit-scrollbar{width:10px}
.dsh-skill-search::-webkit-scrollbar-track{background:transparent}
.dsh-skill-search::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:6px;border:2px solid transparent;background-clip:content-box}
.dsh-skill-search::-webkit-scrollbar-thumb:hover{background-color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search *{box-sizing:border-box}
.dsh-skill-search-form{display:flex;gap:8px;align-items:flex-start}
.dsh-skill-search-input{flex:1 1 auto;min-width:0;padding:6px 10px;font:inherit;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);outline:none}
.dsh-skill-search-input::placeholder{color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search-input:focus-visible{border-color:var(--dsw-alias-label-tertiary);box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-2)}
.dsh-skill-search-button{flex:0 0 auto;padding:6px 12px;font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);cursor:pointer}
.dsh-skill-search-button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-skill-search-button:disabled{cursor:default;color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search-filters{display:flex;flex-wrap:wrap;gap:6px}
.dsh-skill-search-chip{padding:2px 10px;font:inherit;font-size:var(--dsw-font-xxs-12,12px);color:var(--dsw-alias-label-secondary);background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;cursor:pointer}
.dsh-skill-search-chip[aria-pressed="true"]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-tertiary)}
.dsh-skill-search-status{margin:0;color:var(--dsw-alias-label-secondary)}
.dsh-skill-search-status[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}
.dsh-skill-search-warning{margin:0;padding:6px 8px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);border-left:2px solid var(--dsw-alias-state-warn-tertiary);border-radius:var(--dsw-radius-sm,6px);font-size:var(--dsw-font-xxs-12,12px)}
.dsh-skill-search-notice{margin:0;padding:6px 8px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);font-size:var(--dsw-font-xxs-12,12px)}
.dsh-skill-search-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.dsh-skill-search-card{border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,10px);background:var(--dsw-alias-bg-base);overflow:hidden}
.dsh-skill-search-card[data-open="true"]{border-color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search-card-toggle{display:flex;flex-direction:column;gap:4px;width:100%;margin:0;padding:10px;font:inherit;color:inherit;text-align:left;background:transparent;border:0;cursor:pointer}
.dsh-skill-search-card-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-skill-search-card-top{display:flex;align-items:center;gap:8px;justify-content:space-between}
.dsh-skill-search-name{font-weight:600;overflow-wrap:anywhere}
.dsh-skill-search-source{flex:0 0 auto;padding:0 8px;font-size:var(--dsw-font-xxxs-11,11px);line-height:18px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-radius:999px}
.dsh-skill-search-meta{margin:0;font-size:var(--dsw-font-xxs-12,12px);color:var(--dsw-alias-label-tertiary)}
.dsh-skill-search-description{display:-webkit-box;margin:0;overflow:hidden;color:var(--dsw-alias-label-secondary);-webkit-box-orient:vertical;-webkit-line-clamp:2}
.dsh-skill-search-detail{display:flex;flex-direction:column;gap:6px;padding:0 10px 10px;border-top:1px solid var(--dsw-alias-bg-layer-2)}
.dsh-skill-search-row{display:flex;gap:8px;font-size:var(--dsw-font-xxs-12,12px)}
.dsh-skill-search-label{flex:0 0 auto;min-width:44px;color:var(--dsw-alias-label-tertiary)}
.dsh-skill-search-value{min-width:0;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;white-space:pre-wrap}
.dsh-skill-search-tags{display:flex;flex-wrap:wrap;gap:4px}
.dsh-skill-search-tag{padding:0 6px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1);border-radius:999px;font-size:var(--dsw-font-xxxs-11,11px);line-height:16px}
.dsh-skill-search-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:2px}
.dsh-skill-search-install{padding:4px 14px;font:inherit;font-weight:600;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);cursor:pointer}
.dsh-skill-search-install:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-skill-search-install:disabled{cursor:default;color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search-installed{margin:0;padding:6px 10px;font-size:var(--dsw-font-xxs-12,12px);font-weight:600;color:#fff;background:var(--dsw-alias-state-success-primary);border:1px solid var(--dsw-alias-state-success-primary);border-radius:var(--dsw-radius-sm,8px)}
.dsh-skill-search-install-error{margin:4px 0 0;font-size:var(--dsw-font-xxs-12,12px);color:var(--dsw-alias-state-error-primary)}
`

    /** Guide glyph drawn beside the guide entry's title. */
    function SkillSearchGlyph(props) {
      const size = props !== null && props !== undefined && typeof props.size === 'number' ? props.size : 16
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
        'aria-hidden': true, style: { display: 'block' },
      },
        h('circle', { cx: 10.5, cy: 10.5, r: 6.5 }),
        h('path', { d: 'M15.6 15.6 21 21' }),
      )
    }

    /**
     * Replace `{name}` placeholders with the given values.
     * @param template - localized template.
     * @param params - substitution values.
     * @returns the filled text.
     */
    function fill(template, params) {
      return String(template).replace(/\{(\w+)\}/gu, (match, key) => {
        const value = params[key]
        return value === undefined ? match : String(value)
      })
    }

    /**
     * Read the persisted installed-id list; malformed data falls back to [].
     * @returns string ids.
     */
    function readInstalledIds() {
      try {
        const raw = window.localStorage.getItem(INSTALLED_STORAGE_KEY)
        const parsed = raw === null ? null : JSON.parse(raw)
        return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : []
      } catch (_storageUnavailable) {
        return []
      }
    }

    /** Current interface language, refreshed by `apply` from the locale service. */
    let currentLanguage = () => 'zh'

    /**
     * Translate through this package's own dictionary, so the panel still reads
     * correctly when the seat supplies no translator of its own.
     * @param key - dictionary key.
     * @returns the localized text, or `undefined` for a key this package does not own.
     */
    function ownText(key) {
      const dictionary = currentLanguage() === 'en' ? en : zh
      const value = dictionary[key]
      return typeof value === 'string' ? value : undefined
    }

    /**
     * Resolve panel copy from this package's dictionary first: the seat may bind
     * a translator to another namespace. A seat translator is used only for keys
     * this package does not define.
     * @param props - slot component props.
     * @returns a translator returning user text.
     */
    function pickTranslator(props) {
      const supplied = props !== null && props !== undefined && typeof props.t === 'function' ? props.t : undefined
      return function translate(key) {
        const own = ownText(key)
        if (own !== undefined) return own
        if (supplied === undefined) return key
        const text = supplied(key)
        return typeof text === 'string' && text !== '' ? text : key
      }
    }

    /**
     * Read a source label from the dictionary.
     * @param t - translator.
     * @param source - normalized source id.
     * @returns a label.
     */
    function sourceLabel(t, source) {
      return source === 'github' ? t('source.github') : t('source.clawhub')
    }

    /**
     * Render a download count; unknown counts stay visibly unknown.
     * @param t - translator.
     * @param item - normalized skill entry.
     * @returns the display text.
     */
    function downloadText(t, item) {
      if (typeof item.downloads !== 'number') return t('card.unknown')
      try {
        return item.downloads.toLocaleString()
      } catch (_formatFailed) {
        return String(item.downloads)
      }
    }

    /**
     * Render an ISO timestamp in the viewer's language.
     * @param value - ISO timestamp.
     * @returns a date string, or the raw value when unparsable.
     */
    function dateText(value) {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      try {
        return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      } catch (_formatFailed) {
        return date.toISOString().slice(0, 10)
      }
    }

    /** One labelled detail row. */
    function DetailRow(props) {
      return h('div', { className: 'dsh-skill-search-row' },
        h('span', { className: 'dsh-skill-search-label' }, props.label),
        h('span', { className: 'dsh-skill-search-value' }, props.children),
      )
    }

    /** One skill card: collapsed summary plus, when open, its detail area. */
    function SkillCard(props) {
      const {
        t, item, open, onToggle,
        onInstall, installing, installed, installError,
      } = props
      const label = sourceLabel(t, item.source)
      const tags = Array.isArray(item.tags) ? item.tags : []
      const downloadTitle = item.downloadsMetric === 'stars'
        ? t('card.starsTitle')
        : typeof item.downloads === 'number' ? undefined : t('card.unknownTitle')
      return h('li', { className: 'dsh-skill-search-card', 'data-open': open ? 'true' : 'false' },
        h('button', {
          type: 'button',
          className: 'dsh-skill-search-card-toggle',
          'aria-expanded': open,
          title: open ? t('card.collapse') : t('card.expand'),
          onClick: onToggle,
        },
          h('span', { className: 'dsh-skill-search-card-top' },
            h('span', { className: 'dsh-skill-search-name' }, item.name),
            h('span', { className: 'dsh-skill-search-source' }, label),
          ),
          h('span', { className: 'dsh-skill-search-meta' },
            h('span', { title: downloadTitle },
              `${t('card.downloads')} ${downloadText(t, item)}${item.downloadsMetric === 'stars' ? ' ★' : ''}`,
            ),
          ),
          h('p', { className: 'dsh-skill-search-description' },
            item.description === null || item.description === undefined || item.description === ''
              ? t('card.noDescription')
              : item.description),
        ),
        open ? h('div', { className: 'dsh-skill-search-detail' },
          h(DetailRow, { label: t('card.name') }, item.name),
          h(DetailRow, { label: t('card.source') }, label),
          item.author === null || item.author === undefined ? null
            : h(DetailRow, { label: t('card.author') }, item.author),
          item.version === null || item.version === undefined ? null
            : h(DetailRow, { label: t('card.version') }, item.version),
          item.updatedAt === null || item.updatedAt === undefined ? null
            : h(DetailRow, { label: t('card.updated') }, dateText(item.updatedAt)),
          tags.length === 0 ? null : h(DetailRow, { label: t('card.tags') },
            h('span', { className: 'dsh-skill-search-tags' },
              tags.map((tag, index) => h('span', {
                className: 'dsh-skill-search-tag',
                key: `${tag}:${index}`,
              }, tag))),
          ),
          h('div', { className: 'dsh-skill-search-actions' },
            installed === true
              ? h('p', { className: 'dsh-skill-search-installed', role: 'status' }, t('card.installed'))
              : h('button', {
                type: 'button', className: 'dsh-skill-search-install',
                disabled: installing === true,
                onClick: () => onInstall(item),
              }, installing === true
                ? t('card.installing')
                : (installError === undefined ? t('card.install') : t('card.installRetry'))),
          ),
          installError === undefined ? null : h('p', {
            className: 'dsh-skill-search-install-error',
            role: 'status',
          }, installError),
        ) : null,
      )
    }

    /** The panel body mounted in the tab. */
    function SkillSearchBody(props) {
      const t = pickTranslator(props)
      const [text, setText] = React.useState('')
      const [filter, setFilter] = React.useState('all')
      const [openId, setOpenId] = React.useState(null)
      const [installing, setInstalling] = React.useState(() => new Set())
      const [installed, setInstalled] = React.useState(() => new Set(readInstalledIds()))
      const [installErrors, setInstallErrors] = React.useState(() => new Map())
      const [notice, setNotice] = React.useState(null)
      const [state, setState] = React.useState({ status: 'idle', results: [], errors: [], query: '', message: '' })
      const requestSeq = React.useRef(0)
      const abortRef = React.useRef(undefined)
      const timerRef = React.useRef(undefined)
      const tRef = React.useRef(t)
      tRef.current = t

      const runSearch = React.useCallback(async (query) => {
        const ticket = requestSeq.current + 1
        requestSeq.current = ticket
        if (abortRef.current !== undefined) abortRef.current.abort()
        const controller = typeof AbortController === 'function' ? new AbortController() : undefined
        abortRef.current = controller
        setState(previous => ({
          status: 'loading',
          results: previous.query === query ? previous.results : [],
          errors: [],
          query,
          message: '',
        }))
        let url
        try {
          url = new URL(SEARCH_ROUTE, window.location.origin)
        } catch (_unresolvableRoute) {
          setState({
            status: 'error', results: [], errors: [], query,
            message: String(tRef.current('status.routeInvalid')),
          })
          return
        }
        url.searchParams.set('q', query)
        try {
          const response = await fetch(url.toString(), {
            headers: { accept: 'application/json' },
            signal: controller === undefined ? undefined : controller.signal,
          })
          const body = await response.json().catch(() => null)
          if (ticket !== requestSeq.current) return
          if (!response.ok) {
            const message = body !== null && body.error !== undefined && typeof body.error.message === 'string'
              ? body.error.message
              : `HTTP ${response.status}`
            setState({ status: 'error', results: [], errors: body === null || !Array.isArray(body.errors) ? [] : body.errors, query, message })
            return
          }
          setState({
            status: 'done',
            results: body !== null && Array.isArray(body.results) ? body.results : [],
            errors: body !== null && Array.isArray(body.errors) ? body.errors : [],
            query,
            message: '',
          })
        } catch (error) {
          if (controller !== undefined && controller.signal.aborted) return
          if (ticket !== requestSeq.current) return
          setState({
            status: 'error', results: [], errors: [], query,
            message: error instanceof Error && error.message !== '' ? error.message : 'network error',
          })
        }
      }, [])

      React.useEffect(() => () => {
        if (timerRef.current !== undefined) clearTimeout(timerRef.current)
        if (abortRef.current !== undefined) abortRef.current.abort()
      }, [])

      React.useEffect(() => {
        const query = text.trim()
        if (timerRef.current !== undefined) clearTimeout(timerRef.current)
        if (query === '') {
          requestSeq.current += 1
          if (abortRef.current !== undefined) abortRef.current.abort()
          setState({ status: 'idle', results: [], errors: [], query: '', message: '' })
          return undefined
        }
        timerRef.current = setTimeout(() => { void runSearch(query) }, SEARCH_DEBOUNCE_MS)
        return () => { if (timerRef.current !== undefined) clearTimeout(timerRef.current) }
      }, [text, runSearch])

      React.useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), NOTICE_TIMEOUT_MS)
        return () => clearTimeout(timer)
      }, [notice])

      React.useEffect(() => {
        try {
          window.localStorage.setItem(INSTALLED_STORAGE_KEY, JSON.stringify(Array.from(installed)))
        } catch (_storageUnavailable) {
          /* The badge still updates for this mount. */
        }
      }, [installed])

      React.useEffect(() => {
        let disposed = false
        let url
        try {
          url = new URL(INSTALLED_ROUTE, window.location.origin)
        } catch (_unresolvableRoute) {
          return undefined
        }
        fetch(url.toString(), { headers: { accept: 'application/json' } })
          .then(async (response) => {
            if (disposed || !response.ok) return
            const body = await response.json().catch(() => null)
            if (disposed) return
            const list = body !== null && Array.isArray(body.installed) ? body.installed : null
            if (list !== null) setInstalled(new Set(list))
          })
          .catch(() => { /* Older host build: keep the localStorage view. */ })
        return () => { disposed = true }
      }, [])

      const install = React.useCallback((item) => {
        if (installing.has(item.id) || installed.has(item.id)) return
        setInstalling(previous => {
          const next = new Set(previous)
          next.add(item.id)
          return next
        })
        setInstallErrors(previous => {
          const next = new Map(previous)
          next.delete(item.id)
          return next
        })
        const controller = typeof AbortController === 'function' ? new AbortController() : undefined
        let pendingTimer = undefined
        let timeoutTimer = undefined
        const clearTimers = () => {
          if (pendingTimer !== undefined) clearTimeout(pendingTimer)
          if (timeoutTimer !== undefined) clearTimeout(timeoutTimer)
        }
        const finish = (ok, message) => {
          clearTimers()
          setInstalling(previous => {
            const next = new Set(previous)
            next.delete(item.id)
            return next
          })
          if (ok) {
            setInstalled(previous => {
              const next = new Set(previous)
              next.add(item.id)
              return next
            })
            setNotice(fill(tRef.current('notice.installed'), { name: item.name, dir: message }))
          } else {
            setInstallErrors(previous => {
              const next = new Map(previous)
              next.set(item.id, message)
              return next
            })
            setNotice(fill(tRef.current('notice.installFailed'), { name: item.name, message }))
          }
        }
        pendingTimer = setTimeout(() => {
          setNotice(fill(tRef.current('notice.installPending'), { name: item.name }))
        }, INSTALL_PENDING_MS)
        let url
        try {
          url = new URL(INSTALL_ROUTE, window.location.origin)
        } catch (_unresolvableRoute) {
          finish(false, String(tRef.current('status.routeInvalid')))
          return
        }
        timeoutTimer = setTimeout(() => {
          if (controller !== undefined) controller.abort()
          const message = fill(tRef.current('notice.installTimeout'), {
            minutes: Math.round(INSTALL_CLIENT_TIMEOUT_MS / 60000),
          })
          clearTimers()
          setInstalling(previous => {
            const next = new Set(previous)
            next.delete(item.id)
            return next
          })
          setInstallErrors(previous => {
            const next = new Map(previous)
            next.set(item.id, message)
            return next
          })
          setNotice(message)
        }, INSTALL_CLIENT_TIMEOUT_MS)
        void fetch(url.toString(), {
          method: 'POST',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify({ id: item.id }),
          signal: controller === undefined ? undefined : controller.signal,
        }).then(async (response) => {
          const body = await response.json().catch(() => null)
          if (response.status === 404) {
            finish(false, fill(tRef.current('notice.installRouteMissing'), { status: String(response.status) }))
            return
          }
          if (response.status === 409) {
            finish(true, '')
            setNotice(fill(tRef.current('notice.alreadyInstalled'), { name: item.name }))
            return
          }
          if (!response.ok || body === null || body.ok !== true) {
            const message = body !== null && typeof body === 'object' && body.error !== null
              && typeof body.error === 'object' && typeof body.error.message === 'string'
              ? body.error.message
              : `HTTP ${response.status}`
            finish(false, message)
            return
          }
          finish(true, typeof body.dir === 'string' ? body.dir : '')
          const deps = body !== null && typeof body === 'object' && body.dependencies !== null
            && typeof body.dependencies === 'object' ? body.dependencies : null
          if (deps !== null && deps.status === 'failed') {
            const code = typeof deps.code === 'string' ? deps.code : 'exit'
            const manager = typeof deps.manager === 'string' ? deps.manager : '?'
            if (code === 'missing') {
              setNotice(fill(tRef.current('notice.depsMissing'), { name: item.name, manager }))
            } else if (code === 'timeout') {
              setNotice(fill(tRef.current('notice.depsTimeout'), { name: item.name }))
            } else {
              setNotice(fill(tRef.current('notice.installedDepsFailed'), {
                name: item.name,
                message: typeof deps.message === 'string' && deps.message !== '' ? deps.message : 'unknown error',
              }))
            }
          } else if (deps !== null && deps.status === 'installed') {
            setNotice(fill(tRef.current('notice.installedDeps'), { name: item.name }))
          }
        }).catch((error) => {
          if (controller !== undefined && controller.signal.aborted) return
          finish(false, String(error))
        }).finally(() => { clearTimeout(timeoutTimer) })
      }, [installing, installed])

      const visible = state.results.filter(item => filter === 'all' || item.source === filter)
      const counts = { all: state.results.length, clawhub: 0, github: 0 }
      for (const item of state.results) {
        if (item.source === 'github') counts.github += 1
        else counts.clawhub += 1
      }
      const message = state.message === '' ? '' : state.message

      return h('section', { className: 'dsh-skill-search', 'aria-label': t('panel.aria') },
        h('form', {
          className: 'dsh-skill-search-form',
          onSubmit: (event) => {
            event.preventDefault()
            const query = text.trim()
            if (query === '') { setNotice(t('search.emptyHint')); return }
            if (timerRef.current !== undefined) clearTimeout(timerRef.current)
            void runSearch(query)
          },
        },
          h('input', {
            className: 'dsh-skill-search-input',
            type: 'search',
            value: text,
            placeholder: t('search.placeholder'),
            'aria-label': t('search.aria'),
            autoComplete: 'off',
            spellCheck: false,
            onChange: (event) => setText(event.target.value),
          }),
          h('button', {
            className: 'dsh-skill-search-button',
            type: 'submit',
            disabled: state.status === 'loading',
          }, t('search.action')),
        ),
        h('div', { className: 'dsh-skill-search-filters', role: 'group', 'aria-label': t('filter.aria') },
          [['all', t('filter.all')], ['clawhub', t('source.clawhub')], ['github', t('source.github')]]
            .map(([value, label]) => h('button', {
              key: value,
              type: 'button',
              className: 'dsh-skill-search-chip',
              'aria-pressed': filter === value,
              onClick: () => setFilter(value),
            }, `${label} ${counts[value]}`)),
        ),
        notice === null ? null : h('p', { className: 'dsh-skill-search-notice', role: 'status' }, notice),
        state.errors.map(error => h('p', {
          className: 'dsh-skill-search-warning',
          key: error.source,
          title: typeof error.message === 'string' ? error.message : undefined,
        }, fill(t('source.unavailable'), { source: sourceLabel(t, error.source) }))),
        state.status === 'idle' ? h('p', { className: 'dsh-skill-search-status' }, t('status.idle')) : null,
        state.status === 'loading' ? h('p', { className: 'dsh-skill-search-status' }, t('status.loading')) : null,
        state.status === 'error' ? h('p', { className: 'dsh-skill-search-status', 'data-tone': 'error' },
          fill(t('status.error'), { message }),
          h('button', {
            type: 'button',
            className: 'dsh-skill-search-button',
            style: { marginLeft: '8px' },
            onClick: () => { void runSearch(state.query) },
          }, t('status.retry')),
        ) : null,
        state.status === 'done' ? h('p', { className: 'dsh-skill-search-status' },
          fill(t('status.count'), { count: visible.length })) : null,
        state.status === 'done' && visible.length === 0
          ? h('p', { className: 'dsh-skill-search-status' }, t('status.empty'))
          : null,
        visible.length === 0 ? null : h('ul', { className: 'dsh-skill-search-list' },
          visible.map(item => h(SkillCard, {
            key: item.id,
            t,
            item,
            open: openId === item.id,
            onToggle: () => setOpenId(current => current === item.id ? null : item.id),
            onInstall: install,
            installing: installing.has(item.id),
            installed: installed.has(item.id),
            installError: installErrors.get(item.id),
          })),
        ),
      )
    }

    /**
     * Mount the panel stylesheet; the returned disposer removes it.
     * @returns the style removal disposer, or undefined outside the page.
     */
    function installStyles() {
      if (typeof document === 'undefined' || document.head === null) return undefined
      const style = document.createElement('style')
      style.dataset.dshPlugin = PACKAGE_NAME
      style.textContent = css
      document.head.appendChild(style)
      return () => { style.remove() }
    }

    /**
     * Close this plugin's tabs and strip their persisted records, leaving every
     * unrelated tab, pane and layout untouched.
     * @param ctx - plugin context.
     */
    function removeTabs(ctx) {
      let tabs = []
      try {
        tabs = [...ctx.sidebarRight.openTabs.getSnapshot()]
      } catch (_inventoryUnreadable) {
        tabs = []
      }
      for (const tab of tabs) {
        if (tab.kind !== TAB_KIND) continue
        try {
          if (typeof ctx.sidebarRight.closeIn === 'function') ctx.sidebarRight.closeIn(tab.sessionId, tab.tabId)
        } catch (_closeFailed) {
          // A Session without an adopted surface is cleaned from its saved layout below.
        }
      }
      stripSavedLayouts()
    }

    /** Remove this plugin's tab records from saved Sidebar layouts. */
    function stripSavedLayouts() {
      if (typeof localStorage === 'undefined') return
      const keys = []
      try {
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index)
          if (key !== null && key.startsWith(LAYOUT_KEY_PREFIX)) keys.push(key)
        }
      } catch (_storageUnavailable) {
        return
      }
      for (const key of keys) {
        try {
          const raw = localStorage.getItem(key)
          if (raw === null) continue
          const sessionId = key.slice(LAYOUT_KEY_PREFIX.length)
          const envelope = JSON.parse(raw)
          const layout = envelope !== null && typeof envelope === 'object'
            && envelope.bySession !== null && typeof envelope.bySession === 'object'
            ? envelope.bySession[sessionId]?.layout : undefined
          if (layout === undefined || layout === null || typeof layout !== 'object'
            || layout.tabs === null || typeof layout.tabs !== 'object') continue
          const removed = Object.keys(layout.tabs).filter(id => layout.tabs[id]?.kind === TAB_KIND)
          if (removed.length === 0) continue
          const drop = new Set(removed)
          for (const id of removed) delete layout.tabs[id]
          const emptiedFloats = []
          for (const node of Object.values(layout.nodes === null || layout.nodes === undefined ? {} : layout.nodes)) {
            if (node === null || typeof node !== 'object' || node.kind !== 'pane' || !Array.isArray(node.tabs)) continue
            node.tabs = node.tabs.filter(id => !drop.has(id))
            if (node.tabs.length === 0) {
              delete node.activeTabId
              if (node.host === 'float') emptiedFloats.push(node.id)
            } else if (node.activeTabId === undefined || drop.has(node.activeTabId)) {
              node.activeTabId = node.tabs[node.tabs.length - 1]
            }
          }
          for (const paneId of emptiedFloats) delete layout.nodes[paneId]
          if (Array.isArray(layout.floats)) layout.floats = layout.floats.filter(id => !emptiedFloats.includes(id))
          const activePane = layout.activePaneId === undefined ? undefined : layout.nodes[layout.activePaneId]
          if (activePane === undefined) {
            const dockPane = Object.values(layout.nodes).find(node =>
              node !== null && typeof node === 'object' && node.kind === 'pane' && node.host === 'dock')
            if (dockPane !== undefined) layout.activePaneId = dockPane.id
          }
          localStorage.setItem(key, JSON.stringify(envelope))
        } catch (_unreadableLayout) {
          // Leave a layout this build cannot read exactly as it was.
        }
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const t = ctx.locale.bind(NAMESPACE)
        currentLanguage = function readLanguage() {
          try {
            const service = ctx.get('locale')
            const language = service !== undefined && service !== null && typeof service.get === 'function'
              ? service.get('language')
              : undefined
            return String(language).toLowerCase() === 'en' ? 'en' : 'zh'
          } catch (_unreadableLocale) {
            return 'zh'
          }
        }
        ctx.effect(() => ctx.locale.register(NAMESPACE, { zh, en }), `${PACKAGE_NAME}: copy`)
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          priority: 'extension',
          title: () => t('type.label'),
          guide: [{
            id: 'search',
            order: 60,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: SkillSearchGlyph,
          }],
        }), `${PACKAGE_NAME}: tab type`)
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
          locale: NAMESPACE,
        }, SkillSearchBody)), `${PACKAGE_NAME}: right tab`)
        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: PANEL_ORDER,
          label: () => t('panel.label'),
          locale: NAMESPACE,
        }, SkillSearchGlyph)), `${PACKAGE_NAME}: left entry`)
        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NAMESPACE,
        }, SkillSearchBody)), `${PACKAGE_NAME}: main page`)
        ctx.effect(() => installStyles(), `${PACKAGE_NAME}: styles`)
        ctx.effect(() => () => removeTabs(ctx), `${PACKAGE_NAME}: teardown`)
      },
    }
  },
})
