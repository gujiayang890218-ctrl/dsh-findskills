/**
 * Host half of the Skill Search panel.
 *
 * The panel reads the same public endpoints the `findskill` skill already uses:
 * the ClawHub mirror and the GitHub repository search. Neither can be called
 * from the page itself (the mirror sends no CORS headers), so this half exposes
 * one same-origin GET route under the running web server and joins both sources
 * there. It keeps no state beyond a short-lived response cache.
 */

import { mkdir, writeFile, stat, readdir, readFile } from 'node:fs/promises'
import { accessSync, constants as fsConstants } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
import path from 'node:path'

/** Cordis identity for this plugin. */
export const name = 'dsh-findskills'

/** Same-origin route the client half calls. */
const ROUTE = '/dsh-skill-search/search'

/** ClawHub-compatible skill mirror (the endpoint `findskill` queries). */
const MIRROR_ENDPOINT = 'https://skills.volces.com/api/v1/search'

/** GitHub's public repository search and contents API. */
const GITHUB_API = 'https://api.github.com'

/** ClawHub backend that serves skill file listings and contents. */
const SKILLHUB_API = 'https://api.skillhub.cn/api/v1'

/** Same-origin route the client half calls to install a skill. */
const INSTALL_ROUTE = '/dsh-skill-search/install'

/** Same-origin route the client half polls for the installed-id list. */
const INSTALLED_ROUTE = '/dsh-skill-search/installed'

/** Installation limits: one pass may not flood the disk or stall for hours. */
const INSTALL_FILE_LIMIT = 300
const INSTALL_FILE_BYTES = 512 * 1024
const INSTALL_TOTAL_BYTES = 24 * 1024 * 1024
const INSTALL_TIMEOUT_MS = 30000

/** Dependency installs (npm/pip) get a separate, longer budget. */
const DEP_INSTALL_TIMEOUT_MS = 180000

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
  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: INSTALL_ROUTE, handler: createInstallHandler() }),
    'dsh-skill-search: install route',
  )
  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: INSTALLED_ROUTE, resource: createInstalledResource() }),
    'dsh-skill-search: installed route',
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

/* --------------------------------------------------------------------- */
/* One-click install: download a skill's files and write them under the  */
/* per-user DSH skills directory, the way the SkillHub installer does.   */
/* --------------------------------------------------------------------- */

/** Raised when the target skill directory already exists on disk. */
class AlreadyInstalledError extends Error {}

/**
 * Resolve the per-user DSH skills directory this install writes into.
 * @returns an absolute directory path.
 */
function skillsDirectory() {
  return path.join(homedir(), '.dsh', 'skills')
}

/** Build the installed-list route's `resource` handler. */
function createInstalledResource() {
  return async (request) => {
    if (!isSameOrigin(request)) {
      return jsonResponse(403, { error: { code: 'forbidden', message: 'Cross-origin requests are not accepted.' } })
    }
    return jsonResponse(200, { installed: await listInstalledIds() })
  }
}

/**
 * Map the skills directory to installed ids. Each `_meta.json` written by the
 * install path records its source: `skillhub` → `clawhub:<slug>`,
 * `github` → `github:<owner/repo>`.
 * @returns sorted, de-duplicated ids.
 */
async function listInstalledIds() {
  const ids = new Set()
  try {
    const entries = await readdir(skillsDirectory(), { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const raw = await readFile(path.join(skillsDirectory(), entry.name, '_meta.json'), 'utf8')
        const meta = JSON.parse(raw)
        if (meta === null || typeof meta !== 'object') continue
        if (meta.source === 'github' && typeof meta.owner === 'string' && typeof meta.repo === 'string') {
          ids.add(`github:${meta.owner}/${meta.repo}`)
        } else if (typeof meta.slug === 'string' && meta.slug !== '') {
          ids.add(`clawhub:${meta.slug}`)
        }
      } catch (_unreadableMeta) {
        /* Not installed by this plugin; skip. */
      }
    }
  } catch (_missingSkillsDirectory) {
    /* No skills directory yet: nothing is installed. */
  }
  return Array.from(ids).sort()
}

/** Build the install route's node:http `handler`. */
function createInstallHandler() {
  return async (req, res) => {
    const origin = req.headers.origin
    if (origin !== undefined && origin !== '') {
      const host = req.headers.host
      let accepted = false
      try {
        accepted = new URL(origin).host === host
      } catch (_invalidOrigin) {
        accepted = false
      }
      if (!accepted) {
        await writeHttpResponse(res, jsonResponse(403, { error: { code: 'forbidden', message: 'Cross-origin requests are not accepted.' } }))
        return
      }
    }
    if (req.method !== 'POST') {
      await writeHttpResponse(res, jsonResponse(405, { error: { code: 'method_not_allowed', message: 'Send a POST request.' } }))
      return
    }
    let text
    try {
      text = await readRequestBody(req, INSTALL_BODY_BYTES)
    } catch (_unreadableBody) {
      await writeHttpResponse(res, jsonResponse(400, { error: { code: 'invalid_body', message: 'The request body could not be read.' } }))
      return
    }
    let body
    try {
      body = JSON.parse(text)
    } catch (_unparsableBody) {
      await writeHttpResponse(res, jsonResponse(400, { error: { code: 'invalid_body', message: 'The request body could not be read.' } }))
      return
    }
    const id = body !== null && typeof body === 'object' && typeof body.id === 'string' ? body.id.trim() : ''
    if (id.startsWith('clawhub:')) {
      const slug = sanitizeDirName(id.slice('clawhub:'.length))
      if (slug === null || slug === '') {
        await writeHttpResponse(res, jsonResponse(400, { error: { code: 'invalid_id', message: 'The skill id is not usable.' } }))
        return
      }
      await writeHttpResponse(res, await installFromMirror(slug))
      return
    }
    if (id.startsWith('github:')) {
      const fullName = id.slice('github:'.length)
      const slash = fullName.indexOf('/')
      if (slash <= 0 || slash === fullName.length - 1 || fullName.indexOf('/', slash + 1) !== -1) {
        await writeHttpResponse(res, jsonResponse(400, { error: { code: 'invalid_id', message: 'The repository must be written owner/name.' } }))
        return
      }
      const owner = fullName.slice(0, slash)
      const repo = fullName.slice(slash + 1)
      if (sanitizeDirName(owner) === null || sanitizeDirName(repo) === null) {
        await writeHttpResponse(res, jsonResponse(400, { error: { code: 'invalid_id', message: 'The repository id is not usable.' } }))
        return
      }
      await writeHttpResponse(res, await installFromGitHub(owner, repo))
      return
    }
    await writeHttpResponse(res, jsonResponse(400, { error: { code: 'unsupported_source', message: 'Only clawhub: and github: ids can be installed.' } }))
  }
}

/** Maximum bytes accepted in one install request body. */
const INSTALL_BODY_BYTES = 64 * 1024

/**
 * Read a node:http request body, bounded.
 * @param req - the IncomingMessage.
 * @param limit - maximum bytes.
 * @returns the body text.
 */
function readRequestBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve(Buffer.concat(chunks).toString('utf8'))
    }
    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > limit) {
        fail(new Error('request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', finish)
    req.on('error', fail)
  })
}

/**
 * Write a Fetch Response onto a node:http ServerResponse.
 * @param res - the ServerResponse.
 * @param response - the Fetch Response.
 */
async function writeHttpResponse(res, response) {
  const headers = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  res.writeHead(response.status, headers)
  const body = await response.text()
  res.end(body)
}

/**
 * Download every file of a mirror skill and write it into the skills directory.
 * @param slug - mirror skill slug.
 * @returns the route response.
 */
async function installFromMirror(slug) {
  try {
    const listing = await fetchJson(`${SKILLHUB_API}/skills/${encodeURIComponent(slug)}/files`, MIRROR_HEADERS)
    const files = listing !== null && typeof listing === 'object' && Array.isArray(listing.files) ? listing.files : null
    if (files === null || files.length === 0) throw new Error('upstream listed no files for this skill')
    if (files.length > INSTALL_FILE_LIMIT) throw new Error(`skill lists ${files.length} files (limit ${INSTALL_FILE_LIMIT})`)
    let total = 0
    const entries = []
    for (const record of files) {
      const rel = record !== null && typeof record === 'object' && typeof record.path === 'string' ? record.path : ''
      const size = record !== null && typeof record === 'object' && typeof record.size === 'number' ? record.size : 0
      const safe = safeRelative(rel)
      if (safe === null) throw new Error(`upstream listed an unsafe file path: ${rel.slice(0, 80)}`)
      if (size > INSTALL_FILE_BYTES) throw new Error(`file ${rel} is too large (${size} bytes)`)
      total += size
      if (total > INSTALL_TOTAL_BYTES) throw new Error('skill is too large to install')
      const fileQuery = new URLSearchParams({ path: rel })
      const bytes = await fetchBytes(`${SKILLHUB_API}/skills/${encodeURIComponent(slug)}/file?${fileQuery.toString()}`, MIRROR_HEADERS)
      entries.push({ rel: safe, bytes })
    }
    const detail = await fetchJson(`${SKILLHUB_API}/skills/${encodeURIComponent(slug)}`, MIRROR_HEADERS).catch(() => null)
    const metaContent = detail !== null && typeof detail === 'object' && detail.metaContent !== null
      && typeof detail.metaContent === 'object' ? detail.metaContent : null
    const displayName = metaContent !== null && typeof metaContent.displayName === 'string' && metaContent.displayName.trim() !== ''
      ? metaContent.displayName.trim() : slug
    const target = await writeSkillDir(slug, entries)
    const installedAt = Date.now()
    await writeFile(path.join(target, '_meta.json'), `${JSON.stringify({ slug, installedAt, source: 'skillhub' }, null, 2)}\n`)
    await writeFile(path.join(target, '_skillhub_meta.json'), `${JSON.stringify({ slug, name: displayName, installedAt, source: 'skillhub' }, null, 2)}\n`)
    const dependencies = await installDependencies(target)
    return jsonResponse(200, { ok: true, source: 'clawhub', name: slug, dir: target, files: entries.length, dependencies })
  } catch (error) {
    if (error instanceof AlreadyInstalledError) {
      return jsonResponse(409, { error: { code: 'already_installed', message: error.message } })
    }
    return jsonResponse(502, { error: { code: 'install_failed', message: describeError(error) } })
  }
}

/**
 * Download a repository's files and write them into the skills directory.
 * @param owner - repository owner.
 * @param repo - repository name.
 * @returns the route response.
 */
async function installFromGitHub(owner, repo) {
  try {
    const repository = await fetchJson(`${GITHUB_API}/repos/${owner}/${repo}`, GITHUB_HEADERS)
    const branch = repository !== null && typeof repository === 'object' && typeof repository.default_branch === 'string'
      ? repository.default_branch : null
    if (branch === null) throw new Error('upstream repository has no default branch')
    const treeBody = await fetchJson(`${GITHUB_API}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, GITHUB_HEADERS)
    const blobs = treeBody !== null && typeof treeBody === 'object' && Array.isArray(treeBody.tree)
      ? treeBody.tree.filter(entry => entry !== null && typeof entry === 'object'
        && entry.type === 'blob' && typeof entry.path === 'string'
        && (typeof entry.size !== 'number' || entry.size <= INSTALL_FILE_BYTES))
      : []
    if (blobs.length === 0) throw new Error('repository tree lists no files')
    if (blobs.length > INSTALL_FILE_LIMIT) throw new Error(`repository has ${blobs.length} files (limit ${INSTALL_FILE_LIMIT})`)
    if (!blobs.some(entry => entry.path === 'SKILL.md')) throw new Error('repository has no SKILL.md at its root')
    const chosen = blobs.filter(entry =>
      !entry.path.startsWith('.github/') && !entry.path.startsWith('.git/')
      && !entry.path.includes('/node_modules/') && !entry.path.includes('/.git/'))
    const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}`
    const entries = []
    for (const entry of chosen) {
      const rel = safeRelative(entry.path)
      if (rel === null) throw new Error(`repository contains an unsafe file path: ${entry.path.slice(0, 80)}`)
      const rawUrl = `${rawBase}/${entry.path.split('/').map(encodeURIComponent).join('/')}`
      const bytes = await fetchBytes(rawUrl, GITHUB_HEADERS)
      entries.push({ rel, bytes })
    }
    const skillBytes = await fetchBytes(`${rawBase}/SKILL.md`, GITHUB_HEADERS)
    const dirName = toDirName(readFrontmatter(skillBytes.toString('utf8')).name ?? repo)
    const target = await writeSkillDir(dirName, entries)
    const installedAt = Date.now()
    await writeFile(path.join(target, '_meta.json'), `${JSON.stringify({ source: 'github', owner, repo, branch, installedAt }, null, 2)}\n`)
    const dependencies = await installDependencies(target)
    return jsonResponse(200, { ok: true, source: 'github', name: dirName, dir: target, files: entries.length, dependencies })
  } catch (error) {
    if (error instanceof AlreadyInstalledError) {
      return jsonResponse(409, { error: { code: 'already_installed', message: error.message } })
    }
    return jsonResponse(502, { error: { code: 'install_failed', message: describeError(error) } })
  }
}

/**
 * Write downloaded files under a fresh skill directory, failing when the
 * directory already exists so an install never clobbers the user's files.
 * @param name - directory name.
 * @param entries - relative path plus bytes pairs.
 * @returns the absolute target directory.
 */
async function writeSkillDir(name, entries) {
  const target = path.join(skillsDirectory(), name)
  try {
    const existing = await stat(target)
    if (existing !== undefined) throw new AlreadyInstalledError(`Skill directory already exists: ${target}`)
  } catch (error) {
    if (error instanceof AlreadyInstalledError) throw error
    if (error === null || typeof error !== 'object' || error.code !== 'ENOENT') throw error
  }
  for (const entry of entries) {
    const destination = path.join(target, entry.rel)
    await mkdir(path.dirname(destination), { recursive: true })
    await writeFile(destination, entry.bytes)
  }
  return target
}

/**
 * Install a freshly written skill's dependency libraries when it declares
 * them: `package.json` → `npm install`, otherwise `requirements.txt` →
 * `python -m pip install -r requirements.txt`. Failures are reported, never
 * thrown: the skill files themselves are already in place.
 * @param target - the skill directory just written.
 * @returns a report object for the install response.
 */
async function installDependencies(target) {
  try {
    await stat(path.join(target, 'package.json'))
  } catch (_noPackageJson) {
    try {
      await stat(path.join(target, 'requirements.txt'))
    } catch (_noRequirements) {
      return { status: 'skipped', manager: null, message: '' }
    }
    return runCommand('python -m pip install -r requirements.txt', target, 'pip')
  }
  return runCommand('npm install --no-audit --no-fund', target, 'npm')
}

/**
 * Run a dependency installer inside the skill directory with a hard timeout.
 * Windows runs the command through `cmd /d /s /c` so `.cmd` shims (npm) and
 * PATH/PATHEXT resolution work; other platforms use `/bin/sh -c`. `python`
 * falls back to the `py` launcher when it is not on PATH.
 * @param commandLine - full shell command line.
 * @param cwd - the skill directory.
 * @param manager - report label.
 * @returns a report object.
 */
async function runCommand(commandLine, cwd, manager) {
  const shell = process.platform === 'win32'
    ? { file: process.env.ComSpec ?? 'cmd.exe', prefix: ['/d', '/s', '/c'] }
    : { file: '/bin/sh', prefix: ['-c'] }
  const attempts = [commandLine].concat(
    commandLine.startsWith('python ') ? [`py${commandLine.slice('python'.length)}`] : [])
  let lastError = null
  let spawned = false
  for (const line of attempts) {
    const command = line.match(/^\S+/)[0]
    if (!findOnPath(command, cwd)) {
      lastError = Object.assign(new Error(`command not found: ${command}`), { code: 'ENOENT' })
      continue
    }
    spawned = true
    try {
      await promisify(execFile)(shell.file, [...shell.prefix, line], {
        cwd,
        timeout: DEP_INSTALL_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      })
      return { status: 'installed', manager, message: '' }
    } catch (error) {
      lastError = error
      if (failureReport(error).code !== 'missing') break
    }
  }
  if (!spawned) return { status: 'failed', manager, code: 'missing', message: 'command not found' }
  return { status: 'failed', manager, ...failureReport(lastError) }
}

/**
 * Check whether a command resolves through PATH (plus PATHEXT on Windows).
 * @param command - bare command name, no arguments.
 * @param cwd - directory used to resolve relative PATH entries.
 * @returns true when an executable exists.
 */
function findOnPath(command, cwd) {
  const pathVar = process.env.PATH ?? ''
  const extensions = process.platform === 'win32'
    ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(ext => ext !== '')
    : ['']
  for (const dir of pathVar.split(path.delimiter)) {
    const base = dir === '' ? cwd : (path.isAbsolute(dir) ? dir : path.resolve(cwd, dir))
    for (const ext of extensions) {
      try {
        accessSync(path.join(base, `${command}${ext}`), fsConstants.F_OK)
        return true
      } catch (_notHere) {
        /* keep scanning */
      }
    }
  }
  return false
}

/**
 * Classify a spawn failure so the client can show the right localized notice.
 * @param error - the spawn error.
 * @returns `code` (`missing` | `timeout` | `exit`) plus a short message.
 */
function failureReport(error) {
  if (error !== null && typeof error === 'object') {
    if (error.code === 'ENOENT') return { code: 'missing', message: 'command not found' }
    if (error.killed === true || typeof error.signal === 'string') {
      return { code: 'timeout', message: 'dependency install timed out' }
    }
    const exit = error.code
    const notRecognized = typeof exit === 'number' && (
      (process.platform === 'win32' && exit === 9009)
      || (process.platform !== 'win32' && exit === 127))
    if (notRecognized) return { code: 'missing', message: 'command not found' }
    if (typeof error.message === 'string'
      && /is not recognized as an internal or external command|不是内部或外部命令|无法将.*识别为/.test(error.message)) {
      return { code: 'missing', message: 'command not found' }
    }
  }
  const reason = error !== null && typeof error === 'object' && typeof error.message === 'string'
    ? error.message
    : String(error)
  return { code: 'exit', message: reason.slice(0, 200) }
}

/**
 * Validate a name against the directory naming rules.
 * @param value - candidate id part.
 * @returns the normalized name, or null when unusable.
 */
function sanitizeDirName(value) {
  if (typeof value !== 'string') return null
  const coerced = value.trim().toLowerCase()
  return /^[a-z0-9][a-z0-9-]{0,63}$/u.test(coerced) ? coerced : null
}

/**
 * Coerce arbitrary text into a directory name.
 * @param value - candidate text.
 * @returns a filesystem-safe name.
 */
function toDirName(value) {
  const coerced = String(value).toLowerCase().replace(/[^a-z0-9-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 64)
  return coerced === '' ? 'skill' : coerced
}

/**
 * Map an upstream relative file path onto a safe local relative path.
 * @param rel - upstream path with forward slashes.
 * @returns a platform-separated relative path, or null when unsafe.
 */
function safeRelative(rel) {
  if (typeof rel !== 'string' || rel === '') return null
  const normalized = rel.replace(/\\/gu, '/')
  if (normalized.startsWith('/') || /^[A-Za-z]:/u.test(normalized)) return null
  const parts = normalized.split('/').filter(part => part !== '')
  if (parts.length === 0) return null
  if (parts.some(part => part === '..' || part === '.' || part.includes(':') || part.includes('\0'))) return null
  return parts.join(path.sep)
}

/**
 * Fetch raw bytes with a timeout.
 * @param url - absolute request URL.
 * @param headers - request headers.
 * @returns the response body as a buffer.
 */
async function fetchBytes(url, headers) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), INSTALL_TIMEOUT_MS)
  try {
    const response = await fetch(url, { headers, redirect: 'follow', signal: controller.signal })
    if (!response.ok) throw new Error(`upstream HTTP ${response.status} for ${url.slice(0, 100)}`)
    return Buffer.from(await response.arrayBuffer())
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`request timed out after ${INSTALL_TIMEOUT_MS} ms`)
    throw error
  } finally {
    clearTimeout(timer)
  }
}
