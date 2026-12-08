/**
 * Browser half of the Skill Search panel.
 *
 * Contributes one page type to the LEFT sidebar's global panel list (the
 * `sidebar.panellist` entry renders the icon, the keyed `main` seat renders the
 * page) and keeps the same page available as a right Sidebar tab. The page is a
 * keyword search over the ClawHub mirror and GitHub (through the host half's
 * same-origin route), a card list with name, source, description and download
 * count, an expandable detail area, and a "use" action that writes the skill
 * name back into the conversation composer through the standard `inputActions`
 * prop (with a clipboard fallback where no session-scoped prop is provided).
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
      'card.use': '选用',
      'card.useHint': '已复制「{name}」到剪贴板。技能不会自动安装——回到对话，把名字发给我（说“安装 {name}”），我来装。',
      'card.install': '安装',
      'card.installing': '安装中…',
      'card.installed': '已安装到技能目录',
      'card.installRetry': '安装失败，重试',
      'notice.installed': '已安装「{name}」到 {dir}。新开会话后它就会出现在可用技能列表里。',
      'notice.installFailed': '安装「{name}」失败：{message}',
      'notice.alreadyInstalled': '「{name}」已经安装过了。',
      'card.expand': '展开详情',
      'card.collapse': '收起详情',
      'notice.inserted': '已把「{name}」写入对话输入框。',
      'notice.copied': '已复制技能名「{name}」，可直接粘贴到对话。',
      'notice.copyFailed': '没能写入输入框；请手动输入技能名「{name}」。',
      'panel.label': '技能搜索',
      'insert.template': '使用技能 {name}（{source}）继续处理：',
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
      'card.use': 'Use',
      'card.useHint': 'Copied “{name}” to the clipboard. Skills are not auto-installed — send the name in the chat (say “install {name}”) and the agent will install it.',
      'card.install': 'Install',
      'card.installing': 'Installing…',
      'card.installed': 'Installed to the skills directory',
      'card.installRetry': 'Failed, retry',
      'notice.installed': 'Installed “{name}” into {dir}. It will appear in the skills list in a new session.',
      'notice.installFailed': 'Failed to install “{name}”: {message}',
      'notice.alreadyInstalled': '“{name}” is already installed.',
      'card.expand': 'Show details',
      'card.collapse': 'Hide details',
      'notice.inserted': 'Wrote “{name}” into the conversation input.',
      'notice.copied': 'Copied “{name}”; paste it into the conversation.',
      'notice.copyFailed': 'Could not write to the input; type “{name}” manually.',
      'panel.label': 'Skill Search',
      'insert.template': 'Use the skill {name} ({source}) to continue:',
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
.dsh-skill-search-use{padding:4px 14px;font:inherit;font-weight:600;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-label-quaternary);border-radius:var(--dsw-radius-sm,8px);cursor:pointer}
.dsh-skill-search-use:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-skill-search-used{margin:0;padding:6px 10px;font-size:var(--dsw-font-xxs-12,12px);line-height:1.5;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-label-secondary);border-radius:var(--dsw-radius-sm,8px)}
.dsh-skill-search-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:2px}
.dsh-skill-search-install{padding:4px 14px;font:inherit;font-weight:600;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);cursor:pointer}
.dsh-skill-search-install:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-skill-search-install:disabled{cursor:default;color:var(--dsw-alias-label-quaternary)}
.dsh-skill-search-installed{margin:0;padding:6px 10px;font-size:var(--dsw-font-xxs-12,12px);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-state-success-primary);border-radius:var(--dsw-radius-sm,8px)}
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

    /**
     * Copy text to the clipboard when the page allows it.
     * @param value - text to copy.
     * @returns whether the copy succeeded.
     */
    async function copyText(value) {
      if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
        try {
          await navigator.clipboard.writeText(value)
          return true
        } catch (_copyFailed) {
          // Fall through to the execCommand path below.
        }
      }
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        area.remove()
        return ok
      } catch (_fallbackFailed) {
        return false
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
        t, item, open, onToggle, onUse, used,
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
            used === true
              ? h('p', { className: 'dsh-skill-search-used', role: 'status' },
                fill(t('card.useHint'), { name: item.name }))
              : h('button', {
                type: 'button', className: 'dsh-skill-search-use',
                onClick: () => onUse(item),
              }, t('card.use')),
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
      const inputActions = props.inputActions
      const [text, setText] = React.useState('')
      const [filter, setFilter] = React.useState('all')
      const [openId, setOpenId] = React.useState(null)
      const [used, setUsed] = React.useState(() => new Set())
      const [installing, setInstalling] = React.useState(() => new Set())
      const [installed, setInstalled] = React.useState(() => new Set())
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

      const use = React.useCallback((item) => {
        const label = sourceLabel(tRef.current, item.source)
        const payload = fill(tRef.current('insert.template'), { name: item.name, source: label })
        const markUsed = () => setUsed(previous => {
          const next = new Set(previous)
          next.add(item.id)
          return next
        })
        const actions = inputActions
        if (actions !== undefined && actions !== null
          && typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
          try {
            const span = actions.captureInsertion()
            if (actions.insertText(payload, span) === true) {
              markUsed()
              setNotice(fill(tRef.current('notice.inserted'), { name: item.name }))
              return
            }
          } catch (_insertUnavailable) {
            // Fall through to the clipboard path below.
          }
        }
        void copyText(item.name).then((copied) => {
          if (copied) markUsed()
          setNotice(copied
            ? fill(tRef.current('notice.copied'), { name: item.name })
            : fill(tRef.current('notice.copyFailed'), { name: item.name }))
        })
      }, [inputActions])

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
        const settle = (ok, message) => {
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
        let url
        try {
          url = new URL(INSTALL_ROUTE, window.location.origin)
        } catch (_unresolvableRoute) {
          settle(false, String(tRef.current('status.routeInvalid')))
          return
        }
        void fetch(url.toString(), {
          method: 'POST',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify({ id: item.id }),
        }).then(async (response) => {
          const body = await response.json().catch(() => null)
          if (response.status === 409) {
            settle(true, '')
            setNotice(fill(tRef.current('notice.alreadyInstalled'), { name: item.name }))
            return
          }
          if (!response.ok || body === null || body.ok !== true) {
            const message = body !== null && typeof body === 'object' && body.error !== null
              && typeof body.error === 'object' && typeof body.error.message === 'string'
              ? body.error.message
              : `HTTP ${response.status}`
            settle(false, message)
            return
          }
          settle(true, typeof body.dir === 'string' ? body.dir : '')
        }).catch((error) => settle(false, String(error)))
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
            onUse: use,
            used: used.has(item.id),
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
