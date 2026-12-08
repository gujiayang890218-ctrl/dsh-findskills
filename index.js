/**
 * Host half of the Skill Search panel.
 *
 * The panel reads the same public endpoints the `findskill` skill already uses:
 * the ClawHub mirror and the GitHub repository search. Neither can be called
 * from the page itself (the mirror sends no CORS headers), so this half exposes
 * one same-origin GET route under the running web server and joins both sources
 * there. It keeps no state beyond a short-lived response cache.
 */

/** Cordis identity for this plugin. */
export const name = 'skill-search'

/** Same-origin route the client half calls. */
const ROUTE = '/dsh-skill-search/search'

/** ClawHub-compatible skill mirror (the endpoint `findskill` queries). */
const MIRROR_ENDPOINT = 'https://skills.volces.com/api/v1/search'

/** GitHub's public repository search and contents API. */
const GITHUB_API = 'https://api.github.com'

/** Per-source result caps; the panel renders one list of cards. */
const MIRROR_RESULT_LIMIT = 12
const GITHUB_RESULT_LIMIT = 6

/** Upstream calls give up after this long so one slow source cannot stall the route. */
const REQUEST_TIMEOUT_MS = 12000

/** Repeat searches reuse this answer for a short window. */
const CACHE_TTL_MS = 120000
const CACHE_LIMIT = 40

/** Longest accepted keyword; longer input is rejected rather than truncated silently. */
const MAX_QUERY_LENGTH = 100

const USER_AGENT = 'dsh-findskills/1.0.0'
const GITHUB_HEADERS = Object.freeze({
  accept: 'application/vnd.github+json',
  'user-agent': USER_AGENT,
})
const MIRROR_HEADERS = Object.freeze({ accept: 'application/json', 'user-agent': USER_AGENT })

/** Resolved answers by normalized query. */
const cache = new Map()

/** Cordis services this plugin needs before it registers the route. */
export const inject = ['webServer']

/**
 * Register the search route with the running web server; the disposer removes
 * it again, so unloading the plugin leaves no reachable endpoint behind.
 * @param ctx - host plugin context.
 */
export function apply(ctx) {
  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: ROUTE, resource: createSearchResource() }),
    'dsh-skill-search: search route',
  )
}

/** Build the route's `resource` handler. */
function createSearchResource() {
  return async (request) => {
    if (!isSameOrigin(request)) {
      return jsonResponse(403, { error: { code: 'forbidden', message: 'Cross-origin requests are not accepted.' } })
    }
    let query
    try {
      query = (new URL(request.url).searchParams.get('q') ?? '').trim()
    } catch (_unparsableUrl) {
      return jsonResponse(400, { error: { code: 'invalid_query', message: 'The query could not be read.' } })
    }
    if (query.length === 0) {
      return jsonResponse(400, { error: { code: 'empty_query', message: 'Enter a keyword to search for.' } })
    }
    if (query.length > MAX_QUERY_LENGTH) {
      return jsonResponse(400, {
        error: { code: 'query_too_long', message: `Keywords are limited to ${MAX_QUERY_LENGTH} characters.` },
      })
    }
    const payload = await searchSkills(query)
    const failedEverything = payload.results.length === 0 && payload.errors.length > 0
    return jsonResponse(failedEverything ? 502 : 200, payload)
  }
}

/**
 * Search both sources and join their results.
 * @param query - trimmed keyword.
 * @returns the response body handed to the client half.
 */
async function searchSkills(query) {
  const cacheKey = query.toLowerCase()
  const hit = cache.get(cacheKey)
  if (hit !== undefined && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.payload, cached: true }
  }
  if (hit !== undefined) cache.delete(cacheKey)

  const [mirror, github] = await Promise.allSettled([searchMirror(query), searchGitHub(query)])
  const results = []
  const errors = []
  if (mirror.status === 'fulfilled') results.push(...mirror.value)
  else errors.push({ source: 'clawhub', message: describeError(mirror.reason) })
  if (github.status === 'fulfilled') results.push(...github.value)
  else errors.push({ source: 'github', message: describeError(github.reason) })

  // ClawHub stays first as the primary registry; within each source the higher
  // download count wins, and entries without a count fall back to the name.
  const sourceRank = { clawhub: 0, github: 1 }
  results.sort((left, right) => {
    const leftRank = sourceRank[left.source] ?? 2
    const rightRank = sourceRank[right.source] ?? 2
    if (leftRank !== rightRank) return leftRank - rightRank
    const leftCount = typeof left.downloads === 'number' ? left.downloads : -1
    const rightCount = typeof right.downloads === 'number' ? right.downloads : -1
    if (leftCount !== rightCount) return rightCount - leftCount
    return left.name.localeCompare(right.name)
  })

  const payload = { query, results, errors, fetchedAt: new Date().toISOString() }
  if (results.length > 0) remember(cacheKey, payload)
  return payload
}

/**
 * Query the ClawHub mirror and normalize its skill records.
 * @param query - trimmed keyword.
 * @returns normalized skill entries.
 */
async function searchMirror(query) {
  const url = `${MIRROR_ENDPOINT}?q=${encodeURIComponent(query)}&limit=${MIRROR_RESULT_LIMIT}`
  const body = await fetchJson(url, MIRROR_HEADERS)
  // `findskill` reads the mirror's `data.results` (axios `response.data.results`);
  // the nested `{ data: { results } }` form is accepted as well so a wrapper change
  // on the mirror does not blank the panel.
  const nested = body !== null && typeof body === 'object' && body.data !== null
    && typeof body.data === 'object' && Array.isArray(body.data.results) ? body.data.results : null
  const items = Array.isArray(body === null ? undefined : body.results)
    ? body.results
    : (nested === null ? [] : nested)
  return items.slice(0, MIRROR_RESULT_LIMIT).map(normalizeMirrorSkill)
}

/**
 * Search GitHub repositories that carry a `SKILL.md` and read its frontmatter.
 * @param query - trimmed keyword.
 * @returns normalized skill entries.
 */
async function searchGitHub(query) {
  const search = `q=${encodeURIComponent(`${query} in:name,description SKILL.md`)}`
    + `&per_page=${GITHUB_RESULT_LIMIT}&page=1`
  const body = await fetchJson(`${GITHUB_API}/search/repositories?${search}`, GITHUB_HEADERS)
  const repositories = body !== null && typeof body === 'object' && Array.isArray(body.items)
    ? body.items.slice(0, GITHUB_RESULT_LIMIT) : []
  return Promise.all(repositories.map(async repository => {
    const fullName = typeof repository.full_name === 'string' ? repository.full_name : ''
    const meta = fullName === '' ? {} : await readSkillFile(fullName).catch(() => ({}))
    return normalizeRepository(repository, meta)
  }))
}

/**
 * Read `SKILL.md` through the contents API and parse its frontmatter.
 * @param fullName - `owner/name` of the repository.
 * @returns parsed frontmatter fields.
 */
async function readSkillFile(fullName) {
  const body = await fetchJson(`${GITHUB_API}/repos/${fullName}/contents/SKILL.md`, GITHUB_HEADERS)
  if (body === null || typeof body !== 'object' || typeof body.content !== 'string') return {}
  return readFrontmatter(Buffer.from(body.content, 'base64').toString('utf8'))
}

/**
 * Parse a leading YAML frontmatter block into a flat field map.
 * @param markdown - the whole file.
 * @returns field name to trimmed value.
 */
function readFrontmatter(markdown) {
  const fields = {}
  if (typeof markdown !== 'string') return fields
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)
  if (block === null) return fields
  for (const line of block[1].split(/\r?\n/)) {
    const match = /^\s*(\w+):\s*(.+)$/.exec(line)
    if (match !== null) fields[match[1]] = match[2].trim().replace(/^["']|["']$/g, '')
  }
  return fields
}

/**
 * Normalize one mirror record the way `findskill` maps it.
 * @param item - raw skill record from the mirror.
 * @returns a normalized skill entry.
 */
function normalizeMirrorSkill(item) {
  const record = item !== null && typeof item === 'object' ? item : {}
  const meta = record.metaContent !== null && typeof record.metaContent === 'object' ? record.metaContent : {}
  const fields = readFrontmatter(meta.skillMd)
  const slug = typeof record.slug === 'string' ? record.slug : ''
  const name = firstText(meta.displayName, meta.DisplayName, fields.name, record.displayName, slug) ?? slug
  const description = firstText(meta.DisplayDescription, fields.description, record.summary, record.description)
  return {
    id: `clawhub:${slug === '' ? name : slug}`,
    name: name === '' ? 'untitled' : name,
    source: 'clawhub',
    description: description === null || description === '' ? null : description,
    // The mirror publishes no download count; the panel renders this as unknown
    // instead of inventing a zero.
    downloads: null,
    downloadsMetric: 'unknown',
    author: firstText(meta.owner, meta.author, record.author),
    version: firstText(record.version),
    updatedAt: toIsoTimestamp(record.updatedAt),
    tags: readTags(meta.Keywords !== undefined ? meta.Keywords : meta.keywords),
    verified: record.verified === true,
  }
}

/**
 * Normalize one GitHub repository plus its `SKILL.md` frontmatter.
 * @param repository - raw repository from the search API.
 * @param meta - frontmatter of the repository's `SKILL.md`, when readable.
 * @returns a normalized skill entry.
 */
function normalizeRepository(repository, meta) {
  const record = repository !== null && typeof repository === 'object' ? repository : {}
  const fields = meta !== null && typeof meta === 'object' ? meta : {}
  const fullName = typeof record.full_name === 'string' ? record.full_name : ''
  const owner = record.owner !== null && typeof record.owner === 'object'
    && typeof record.owner.login === 'string' ? record.owner.login : null
  const name = firstText(fields.name, record.name) ?? (fullName === '' ? 'untitled' : fullName)
  const description = firstText(fields.description, record.description)
  return {
    id: `github:${fullName === '' ? name : fullName}`,
    name,
    source: 'github',
    description: description === null || description === '' ? null : description,
    // GitHub has no download count for a repository; as in `findskill`, the
    // star count stands in for it and the panel labels the approximation.
    downloads: typeof record.stargazers_count === 'number' ? record.stargazers_count : null,
    downloadsMetric: 'stars',
    author: owner,
    version: firstText(fields.version),
    updatedAt: toIsoTimestamp(record.pushed_at !== undefined ? record.pushed_at : record.updated_at),
    tags: Array.isArray(record.topics) ? record.topics.filter(topic => typeof topic === 'string').slice(0, 8) : [],
    verified: false,
  }
}

/**
 * Read a non-empty trimmed string, or `null`.
 * @param values - candidate values in priority order.
 * @returns the first usable text.
 */
function firstText(...values) {
  for (const value of values) {
    if (typeof value !== 'string') continue
    const text = value.trim()
    if (text !== '') return text
  }
  return null
}

/**
 * Read a tag list from mirror metadata.
 * @param value - candidate keyword list.
 * @returns at most eight string tags.
 */
function readTags(value) {
  if (!Array.isArray(value)) return []
  return value.filter(tag => typeof tag === 'string' && tag.trim() !== '').slice(0, 8)
}

/**
 * Normalize an upstream date.
 * @param value - timestamp string or epoch number.
 * @returns an ISO string, or `null` when unusable.
 */
function toIsoTimestamp(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * Fetch JSON with a timeout.
 * @param url - absolute request URL.
 * @param headers - request headers.
 * @returns the parsed body.
 */
async function fetchJson(url, headers) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, { headers, redirect: 'follow', signal: controller.signal })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      const suffix = detail === '' ? '' : `: ${detail.slice(0, 180)}`
      throw new Error(`upstream HTTP ${response.status}${suffix}`)
    }
    return await response.json()
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`request timed out after ${REQUEST_TIMEOUT_MS} ms`)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Turn a rejection into one line fit for the panel's source banner.
 * @param reason - rejection reason.
 * @returns a message.
 */
function describeError(reason) {
  if (reason instanceof Error && reason.message !== '') return reason.message.slice(0, 300)
  return String(reason).slice(0, 300)
}

/** Remember a non-empty answer, evicting the oldest entry past the cap. */
function remember(key, payload) {
  cache.set(key, { at: Date.now(), payload })
  if (cache.size <= CACHE_LIMIT) return
  const oldest = cache.keys().next()
  if (!oldest.done) cache.delete(oldest.value)
}

/**
 * Compare the request's `Origin` (when the browser sends one) with its host.
 * @param request - incoming request.
 * @returns whether the request comes from the page this server hosts.
 */
function isSameOrigin(request) {
  const origin = request.headers.get('origin')
  if (origin === null) return true
  const host = request.headers.get('host')
  try {
    return new URL(origin).host === host
  } catch (_invalidOrigin) {
    return false
  }
}

/** Build a JSON response the page can read. */
function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}
