# dsh-findskills

Skill search panel for DeepSeek Harness (DSH): search skills on the ClawHub mirror and GitHub, review card details, one-click install a skill into `~/.dsh/skills`, or bring a skill name back into the conversation.

- Primary entry: a global panel in the **left sidebar** panel list (`sidebar.panellist` + keyed `main` seat).
- Fallback entry: the same page as a **right Sidebar** tab (`sidebarRightTabs` + `sidebar.right.pane.tab`).
- Host half registers two same-origin routes through `webServer.register` — `GET /dsh-skill-search/search?q=…` and `POST /dsh-skill-search/install` — so the client half needs no CORS.

## Install

- From the DSH plugin market: browse 「技能搜索 / Skill Search」.
- From npm: `npm i dsh-findskills` in the profile, then enable it in Plugins.
- From Git: `dsh plugin add github:gujiayang890218-ctrl/dsh-findskills`.

## Usage

1. Open the 技能搜索 / Skill Search panel from the left sidebar panel list (or the right Sidebar tab).
2. Type a keyword, press Enter or click 搜索 / Search. Results are grouped by source (ClawHub first, GitHub second), sorted by downloads inside each source, and filterable by 全部 / ClawHub / GitHub.
3. Click a card to expand details (name, source, author, version, updated, tags).
4. Click 选用 / Use: the skill name is written into the conversation composer through the session's `inputActions`; when the panel is open as a global page (no session composer in scope), the name is copied to the clipboard instead.
5. Click 安装 / Install: the skill is downloaded into `~/.dsh/skills/<name>` (ClawHub mirror files, or a GitHub repo snapshot) with provenance metadata. Already-installed skills are refused (no overwrite); the button turns green 已安装到技能目录 / Installed once done. Installed skills show up in the available-skills list of **new** sessions.

## Install endpoints

Installs never overwrite an existing directory. Safety limits: ≤ 300 files, ≤ 512 KB per file, ≤ 24 MB total, 30 s timeouts; paths are sanitized (no `..`, no absolute paths).

| Source | Endpoint |
| --- | --- |
| ClawHub files | `https://api.skillhub.cn/api/v1/skills/{slug}/files` + `/skills/{slug}/file?path=…` |
| GitHub snapshot | `https://api.github.com/repos/{owner}/{repo}` + `/git/trees/{branch}?recursive=1` + `raw.githubusercontent.com` |

## Data sources

Public sources only; the plugin stores no data:

| Source | Endpoint |
| --- | --- |
| ClawHub mirror | `https://skills.volces.com/api/v1/search` |
| GitHub | `https://api.github.com/search/repositories` + `contents/SKILL.md` per repo |

Mirror answers carry no download count (shown as “—”); GitHub stars stand in for downloads. Either source failing does not block the other; the host caches answers for 2 minutes (max 40).

## Development

- `index.js` — host half (Cordis): registers the same-origin search and install routes.
- `client.js` — browser half: left panel entry + right tab, card list UI.
- `cordis.patch.yml` — bundle patch (inserts the plugin into the client UI).
- `locale/` — zh-CN / en meta and UI strings. `docs/DETAIL.md` is the plugin detail page.

## License

MIT
