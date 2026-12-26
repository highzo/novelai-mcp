# aihumanstory-mcp

零依赖 MCP 服务器，把 [story.highzo.top](https://story.highzo.top)（品牌 **aihumanstory**）的公开书城、阅读、写作、去 AI 味、多语言翻译与发布能力暴露给任意 MCP 客户端（Claude Desktop / Claude Code / Cursor / VS Code / OpenClaw / WorkBuddy 等）。

- 运行时：**Node.js ≥ 18**（只需要原生 `fetch`），`npm install` 可跳过，没有第三方包。
- 传输：**stdio**（默认，换行分隔的 JSON-RPC 2.0）；`--http <port>` 可开 HTTP 桥接（`POST /mcp`、`GET /healthz`）。
- 协议：MCP `2025-06-18` / `2025-03-26` / `2024-11-05`（按客户端请求版本协商）。
- **23 个工具**：11 个公开只读（无需登录）+ 3 个账号/会话 + 10 个登录后写作（只能操作自己的作品）。

## 安装 / 配置

```jsonc
{
  "mcpServers": {
    "aihumanstory": {
      "command": "node",
      "args": ["/绝对路径/skill-publish/mcp/server.mjs"],
      "env": {
        "AIHUMANSTORY_BASE": "https://story.highzo.top"
      }
    }
  }
}
```

各客户端配置样例见 [`../examples/`](../examples)：`claude_desktop_config.json`、`cursor.mcp.json`、`vscode.mcp.json`、`openclaw.mcp.json`。

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `AIHUMANSTORY_BASE` | `https://story.highzo.top` | 后端地址（自建部署改成自己的域名）；旧名 `NOVELAI_BASE` 兼容 |
| `AIHUMANSTORY_TOKEN` | — | 写作账号 token。设了它就不读写本地 token 文件，优先级最高；旧名 `NOVELAI_TOKEN` 兼容 |
| `AIHUMANSTORY_TOKEN_FILE` | `~/.aihumanstory-mcp-token.json` | `auth_login` / `auth_register` 成功后的存储路径（0600）；会回退读取旧文件 `~/.novelai-mcp-token.json` |

### 权限边界（重要）

- **浏览、搜索、读书、排行、分类、作者、去 AI 味**：不需要 token，纯公开只读。
- **写作**（`plan_book` / `start_write` / `my_books` / `update_book` / `create_chapter` / `translate_book` / `publish_book`）：
  需要**正式账号** token，服务端按 token 校验归属，**只能读写自己的书**；游客 token 得到 `403 code=login_required`，
  本服务器会翻译成可操作提示（调 `auth_login` 或 `auth_register`）。
- **管理员接口**（举报处理、下架、封禁、兑换码、审计）使用 `X-Admin-Key`，**永不暴露给 MCP**，也不在工具清单里。
- token 只在本地与目标站点之间传递；请勿提交到仓库或贴到公开聊天里。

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
  "health": { "ok": true, "service": "aihumanstory", "freeChannels": 2, "users": 286 },
  "geo": { "country": "CN", "lang": "zh", "source": "ip:CN" },
  "deaiScore": 54,
  "hasToken": false
}
```

## 工具清单（23）

### 公开只读 · 无需登录（11）

| 工具 | 参数 | 说明 |
| --- | --- | --- |
| `get_site_info` | `lang?` | 多语言入口、公开 API、OpenAPI、RSS/Atom/JSON Feed 地址 |
| `search_books` | `q? genre? status? sort? lang? limit?` | 搜索公开书城（`sort ∈ hot/updated/new/collect/read/words`） |
| `get_book` | `id, full?, lang?` | 书详情与目录；`full:true` 带 bible/beats（需作者本人） |
| `read_chapter` | `id, index` | 读某章正文（`index` 从 0 起；付费章只返回试读） |
| `list_genres` | `lang?` | 分类、公开作品数、分类页与 API 地址 |
| `list_authors` | `limit? q?` | 公开作者、粉丝数、作品数 |
| `get_rankings` | `by? limit? lang?` | 排行：`hot/reads/words/new/updated` |
| `get_latest_books` | `limit? lang?` | 最近更新的公开书 |
| `scan_ai_flavor` | `text` | A–G 七关体检，返回 `score`（0–99）与命中项 |
| `fix_ai_flavor` | `text` | 按「整句→整分句→词→标点」改写并返回日志 |
| `get_writing_method` | `topic?` | 读长篇方法论：`longform/expand/hook/dialogue/character/outline` |

### 账号与会话（3）

| 工具 | 参数 | 说明 |
| --- | --- | --- |
| `auth_register` | `name account password` | 注册正式写作账号，token 存本地 |
| `auth_login` | `account password` | 登录已有账号，token 存本地 |
| `whoami` | — | 当前登录信息（不含密码哈希） |
| `my_books` | — | 当前账号写的书（需登录） |

### 登录后写作 · 只能改自己的作品（10）

| 工具 | 参数 | 说明 |
| --- | --- | --- |
| `plan_book` | `genre idea? tone? pov? chapters? chapterWords? bookWords? title? hero? hero2? blurb?` | 只排大纲：人物档案 + 规则 + 章纲（30–120 秒） |
| `start_write` | `novelId chapters? extra?` | 后台连写，立刻返回单号；同书有任务则复用（幂等） |
| `write_status` | `jobId?` | 查进度；不传 `jobId` 取当前任务 |
| `stop_write` | `jobId` | 停止任务；已写完的章保留 |
| `update_book` | `id title? titleEn? blurb? blurbEn? genre? tags? cover? published? finished?` | 改书籍元信息 |
| `create_chapter` | `id title? body?` | 新增章节；相同标题+正文重复提交幂等跳过 |
| `translate_book` | `id lang` | 翻译成 `en/ja/es/de/fr/pt/ru`，译文独立存放不覆盖原著 |
| `publish_book` | `id published` | 发布到书城 / 撤回草稿（幂等） |

> 注：`my_books` 计入登录后写作工具（需 token），上表 10 个含 `my_books`。

### 返回格式示例

`search_books`：

```json
{ "total": 20, "returned": 2, "sort": "updated",
  "books": [{ "id": "n_…", "title": "仿生影", "author": "读者5279", "genre": "scifi",
              "chapters": 5, "words": 21410, "url": "https://story.highzo.top/book/n_…" }] }
```

`start_write`：

```json
{
  "message": "这单已经在写了，编号 J-XXXXXX，还要 3 分钟左右。别重复点，写完它自己会停。",
  "reused": false, "throttled": false,
  "job": { "id": "j_…", "code": "J-XXXXXX", "novelId": "n_…", "state": "running",
           "total": 1, "done": 0, "chapterNow": 1, "step": "beats", "percent": 0,
           "remainingSec": 180, "checkAfter": 23, "finishAt": 1797650180 }
}
```

`plan_book` 返回：`novelId / title / titleEn / synopsis / bible{hero,world,rule,chars,threads} / beats[]`。
模型通道不可用时返回 `isError: true` 与原因（不会假装成功、不会编造大纲）。

## 错误约定

工具失败时返回 MCP 标准的 `isError: true`，正文是一句中文/英文可操作提示，例如：

- `需要登录：请先调用 auth_login 或 auth_register。`
- `这个操作需要正式写作账号（游客只能读）。请调用 auth_register 或 auth_login 登录后再试。`
- `开书失败：模型通道当前不可用或返回无法解析（…）。这不是你账号的问题。请稍后重试，或在网页端「我的 → 模型」配置自己的模型 Key 后再用。`

## 开发说明

- `server.mjs` 单文件，流程：`loadToken()` → stdio/HTTP 循环 → `handleRpc()` → 工具 `run()` → `api()`（`fetch` + `AbortSignal.timeout`）。
- 新增工具：往 `TOOLS` 数组加 `{ name, description, inputSchema, run }`，`tools/list` 自动带上并标注 `annotations.access`（`public` / `user-read` / `user-write`）。
- 写操作统一走 `writerApi()`，把 401/403 翻译成登录提示。
- 公开读接口与 `/api/public/*` 同源；限流与 ETag 由服务端处理。

MIT License.
