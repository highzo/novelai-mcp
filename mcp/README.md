# novelai-mcp

零依赖 MCP 服务器，把 [story.highzo.top](https://story.highzo.top) 的写小说、去 AI 味、书城、多语言入口暴露给任意 MCP 客户端（Claude Desktop / Claude Code / Cursor / VS Code / WorkBuddy 等）。

- 运行时：**Node.js ≥ 18**（只需要原生 `fetch`），`npm install` 可跳过，没有第三方包。
- 传输：**stdio**（默认，换行分隔的 JSON-RPC 2.0）；`--http <port>` 可开 HTTP 桥接（`POST /mcp`、`GET /healthz`）。
- 协议：MCP `2025-06-18` / `2025-03-26` / `2024-11-05`（按客户端请求版本协商）。

## 安装 / 配置

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/绝对路径/skill-publish/mcp/server.mjs"],
      "env": {
        "NOVELAI_BASE": "https://story.highzo.top"
      }
    }
  }
}
```

各客户端配置文件位置见 [`../examples/`](../examples)。

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `NOVELAI_BASE` | `https://story.highzo.top` | 后端地址（自建部署改成自己的域名） |
| `NOVELAI_TOKEN` | — | 写作账号 token。设了它就不读写本地 token 文件，优先级最高 |
| `NOVELAI_TOKEN_FILE` | `~/.novelai-mcp-token.json` | `auth_login` / `auth_register` 成功后的存储路径（0600） |

### 账号

- 浏览、搜索、读书、去 AI 味：**不需要 token**。
- 写书（`plan_book` / `start_write` / `my_books` / `update_book` 等）：服务端要求**正式账号**，游客 token 会得到 `403 code=login_required`；
  本服务器会把它翻译成一句可操作的提示。让 Agent 调 `auth_login`（已有账号）或 `auth_register`（新账号）即可。
- token 只在本地与目标站点之间传递；请勿把它提交到仓库或贴到公开聊天里。

## 命令行

```bash
node server.mjs                 # stdio MCP 服务器（给客户端用）
node server.mjs --selftest      # 只读自检：/api/health、/api/geo、/api/deai/scan
node server.mjs --http 3030     # HTTP 桥接：POST /mcp（JSON-RPC 2.0），GET /healthz
```

`--selftest` 输出示例：

```json
{
  "base": "https://story.highzo.top",
  "health": { "ok": true, "service": "novelai", "freeChannels": 1, "users": 178 },
  "geo": { "country": "CN", "lang": "zh", "source": "ip:CN" },
  "deaiScore": 54,
  "hasToken": false
}
```

## 工具

### 公共（无需登录）

#### `get_site_info { lang? }`

返回多语言入口。`lang ∈ zh|en|es|de|fr|ja|pt|ru`，默认 `zh`。

```json
{
  "site": "https://story.highzo.top",
  "languages": [{ "code": "zh", "native": "中文" }, { "code": "de", "native": "Deutsch" }],
  "pages": {
    "home": "https://story.highzo.top/",
    "app": "https://story.highzo.top/?app=1&lang=de",
    "library": "https://story.highzo.top/library?lang=de",
    "landing": "https://story.highzo.top/free-ai-novel-writer?lang=de",
    "welcome": "https://story.highzo.top/welcome?lang=de",
    "terms": "https://story.highzo.top/terms?lang=de",
    "privacy": "https://story.highzo.top/privacy?lang=de"
  },
  "api": { "health": "…", "geo": "…", "books": "…", "deaiScan": "…", "deaiFix": "…", "sitemap": "…", "llms": "…", "robots": "…" }
}
```

#### `search_books { q?, genre?, status?, sort?, lang?, limit? }`

`status ∈ all|serial|done`；`sort ∈ hot|updated|new|collect|read|words`（默认 `updated`）；`limit` 1–50（默认 10）。
`lang` 非 `zh` 时优先返回 `titleEn` / `blurbEn`。

```json
{ "total": 26, "returned": 2, "sort": "updated",
  "books": [{ "id": "n_…", "title": "BONE COLLECTORS", "titleZh": "骨骸回收队", "author": "liu",
              "genre": "scifi", "tags": ["硬科幻"], "status": "serial", "chapters": 1, "words": 5494,
              "url": "https://story.highzo.top/book/n_…" }] }
```

#### `get_book { id, full?, lang? }`

`full:true` 会带 `bible`（hero/world/rule/chars/threads/recap）与 `beats`，仅作者本人可取到；其他人拿不到时该字段为 `null`。

#### `read_chapter { id, index }`

`index` 从 0 开始。返回 `{ bookId, index, total, title, words, body }`。

#### `scan_ai_flavor { text }`

A–G 七关体检，文本至少 20 字。返回 `score`（0–99）、`verdict`、`words`、`paragraphs`、`avgSentenceChars`、`dialogueRatio`、`totalHits`、`gates[]`（每关 `id/hits/examples`）。

#### `fix_ai_flavor { text }`

按「整句 → 整分句 → 词 → 标点」改写。返回 `{ text, before, after, changes, words, trimRatio, log[] }`。
实测：`他缓缓地走进了房间，嘴角微微上扬，露出一丝不易察觉的微笑，心中却涌起一股说不出的复杂情绪。` → `before 54 / after 99`，输出 `他走进了房间，嘴角上扬。`

#### `get_writing_method { topic? }`

`topic ∈ index|longform|expand|hook|dialogue|character|outline`，读取仓库 `references/*.md`；不传返回目录。

### 账号

#### `auth_register { name, account, password }`

笔名 ≤20 字、账号 ≥4 字符且无空格、密码 ≥6 位。成功返回 `{ ok: true, user, tokenSaved }`，token 存本地。

#### `auth_login { account, password }`

成功返回同上。错误会原样说明（账号或密码不对等）。

#### `whoami {}`

`{ loggedIn, canWrite, user: { id, name, handle, avatar, account, guest, … }, prefs }`（**不含密码哈希**）。

### 写作（需要正式账号）

#### `plan_book { genre, idea?, tone?, pov?, chapters?, chapterWords?, bookWords?, title?, hero?, hero2?, blurb? }`

只排大纲，不写正文，耗时 30–120 秒。`chapterWords ≥ 2000`、`bookWords ≥ 20000`（服务端强制下限），`chapters` 4–60。
`title/hero/hero2/blurb` 一旦填写即为硬约束。

```json
{
  "model": "agnes-3.0-flash", "novelId": "n_…", "title": "…", "titleEn": "…",
  "chapterWords": 2200, "bookWords": 20000, "chaptersPlanned": 10,
  "synopsis": "…",
  "bible": {
    "hero": "…", "world": "…", "rule": "…",
    "chars": [{ "name": "…", "role": "…", "want": "…", "fear": "…", "secret": "…", "habit": "…" }],
    "threads": ["…"]
  },
  "beats": [{ "no": 1, "title": "…", "goal": "…", "cost": "…", "hook": "…" }]
}
```

模型通道不可用时返回 `isError: true` 和原因（不会假装成功、不会编造大纲）。

#### `start_write { novelId, chapters?, extra? }`

`chapters` 1–60，默认 1。**立即返回**：

```json
{
  "message": "这单已经在写了，编号 J-XXXXXX，还要 3 分钟左右。别重复点，写完它自己会停。",
  "reused": false, "throttled": false,
  "job": {
    "id": "j_…", "code": "J-XXXXXX", "novelId": "n_…", "state": "running",
    "total": 1, "done": 0, "chapterNow": 1, "words": 0, "targetWords": 20000,
    "step": "beats", "percent": 0, "remainingSec": 180, "elapsedSec": 0,
    "checkAfter": 23, "perChapterSec": 160, "msg": "准备写第 1 章", "error": "",
    "startedAt": 1797650000, "finishAt": 1797650180, "updatedAt": 1797650000
  }
}
```

同一本书已有 `running` 任务时会**复用**返回 `reused: true`，不会起第二个任务。

#### `write_status { jobId? }`

不传 `jobId` 返回当前账号正在跑的任务（没有则 `{ job: null }`）。
`step` 依次为 `beats → seg1 → seg2 → seg3 → fill → save`；`state ∈ running|done|stopped|error`。
建议按返回里的 `checkAfter`（约 20–30 秒）轮询。

#### `stop_write { jobId }`

返回 `{ ok: true }`；已写完的章保留。

#### `my_books {}`

当前账号写的书（精简字段同 `search_books`）。

#### `update_book { id, … }`

可改：`title` `titleEn` `blurb` `blurbEn` `genre` `tags[]` `cover` `published` `finished`。
`cover` 支持渐变代号 `#a|#b|首字` 或已上传的 `/covers/cv_xxx.jpg`。

## 错误约定

工具失败时返回 MCP 标准的 `isError: true`，正文是一句中文/英文可操作提示，例如：

- `这个操作需要正式写作账号（游客只能读）。请调用 auth_register 或 auth_login 登录后再试。`
- `开书失败：模型通道当前不可用或返回无法解析（…）。这不是你账号的问题。请稍后重试，或在网页端「我的 → 模型」配置自己的模型 Key 后再用。`

## 开发说明

- `server.mjs` 单文件，流程：`loadToken()` → stdio/HTTP 循环 → `handleRpc()` → 工具 `run()` → `api()`（`fetch` + `AbortSignal.timeout`）。
- 新增工具：往 `TOOLS` 数组加 `{ name, description, inputSchema, run }`，`tools/list` 自动带上。
- 写操作统一走 `writerApi()`，把 401/403 翻译成登录提示。

MIT License.
