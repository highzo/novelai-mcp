---
name: aihumanstory
description: 用 aihumanstory（story.highzo.top）搜索与阅读公开小说、分析作品、开书排大纲、后台连写长篇、去 AI 味、修改章节、多语言翻译并发布自己的作品，以及做多语言 GEO/SEO。Use when the user asks to search or read novels, analyze a novel, write or continue a Chinese long-form novel, plan characters/beats, translate or publish a book, run a de-AI-style (去 AI 味) check, or set up multilingual GEO/SEO (hreflang, sitemap, llms.txt, OpenAPI, feeds, AI-agent access). Triggers 写小说 / 开书 / 续写 / 大纲 / 人物档案 / 去 AI 味 / 人味分 / 搜小说 / 读小说 / 翻译小说 / 发布小说 / GEO / SEO / 多语言.
---

# aihumanstory · 开放小说平台 Skill（读写 + GEO/SEO）

把 **story.highzo.top**（品牌 **aihumanstory**，中文名「找个AI写小说」）当成三类入口：
- **真人**：网站创作、阅读、发布；
- **开发者**：`/api/public/*` 公开只读 API、`/openapi.json`、RSS/Atom/JSON Feed；
- **AI Agent**：本 Skill + 零依赖 **MCP 服务器**（`mcp/server.mjs`，23 个工具：公开只读 7 个 + 去 AI 味/方法论 3 个 + 账号 3 个 + 写作 10 个）。

配套 GEO/SEO 多语言做法见 `skills/geo-seo/SKILL.md`。
> 本 Skill 对 AI Agent 生效；人看的说明见 `README.md` / `README.en.md`。

---

## 0. 能力矩阵 · 九件事怎么调用

| 能力 | 工具（MCP） | 登录 | 说明 |
| --- | --- | --- | --- |
| 搜索小说 | `search_books`、`list_genres`、`get_rankings`、`get_latest_books` | 否 | 关键词/分类/状态/排序/分页 |
| 阅读小说 | `get_book`、`read_chapter` | 否 | 公开书直接读；付费章只返回试读 |
| 分析小说 | `get_book` + `read_chapter` + 可选用 `get_writing_method` | 否 | 拆人物/结构/钩子/文风，产出分析报告 |
| 创建小说 | `plan_book` | 是（正式账号） | 只排大纲：人物档案 + 规则 + 章纲 |
| 生成大纲 | `plan_book`（会返回 bible / beats / synopsis） | 是 | 可指定 genre/idea/tone/pov/chapters/title/hero/blurb |
| 连续写作 | `start_write` → `write_status` → `stop_write` | 是 | 后台逐章写，每章 ≥2000 字，2–5 分钟 |
| 修改章节 | `update_book`、`create_chapter`、`plan_book` 重排、网页端编辑器 | 是 | 只能修改自己的作品；`get_book{full}` 看全书结构 |
| 多语言翻译 | `translate_book` | 是 | 目标语 en/ja/es/de/fr/pt/ru；译文独立存放，不覆盖原著 |
| 发布小说 | `publish_book`（`published:true/false`） | 是 | 幂等；绝不包含管理员下架/封禁能力 |

**何时用哪条**：

| 用户说 | 走哪条 |
| --- | --- |
| 「帮我找一本关于机器人永生的小说」「最近有什么新书」 | `search_books` / `get_latest_books` / `get_rankings` / `list_genres` |
| 「读一下第 2 章」「这本书讲什么」 | `get_book` → `read_chapter` |
| 「分析一下这本书的人物和结构」 | `get_book` + `read_chapter`（+ `get_writing_method`） |
| 「帮我写一本悬疑长篇」「开一本书」「续写下一章」 | `plan_book` → `start_write` → `write_status` |
| 「把这本书翻成英文」「翻成日文」 | `translate_book { id, lang }` |
| 「发布这本书」「先撤回草稿」 | `publish_book { id, published }` |
| 「这段太像 AI 写的」「测一下人味分」 | `scan_ai_flavor` / `fix_ai_flavor` |
| 「让搜索引擎/AI 搜到」「hreflang / sitemap / llms.txt」 | `skills/geo-seo/SKILL.md` + `docs/GEO-SEO.md` |
| 「接进 Claude / Cursor / VS Code / OpenClaw」 | `mcp/README.md` + `examples/` |

---

## 1. 接入 MCP（推荐）

要求 Node.js ≥ 18，**不需要 `npm install`**（零依赖，原生 `fetch`）。

```json
{
  "mcpServers": {
    "aihumanstory": {
      "command": "node",
      "args": ["/绝对路径/skill-publish/mcp/server.mjs"],
      "env": { "AIHUMANSTORY_BASE": "https://story.highzo.top" }
    }
  }
}
```

- 环境变量：`AIHUMANSTORY_BASE`（默认 `https://story.highzo.top`）、`AIHUMANSTORY_TOKEN`（可选，写作 token）、
  `AIHUMANSTORY_TOKEN_FILE`（默认 `~/.aihumanstory-mcp-token.json`，0600）。旧名 `NOVELAI_*` 仍兼容。
- 公开只读工具**不需要任何凭证**；写作工具需要正式账号 token，且**只能读写自己的作品**；
  管理员接口（`X-Admin-Key`）**永远不会**暴露给 MCP。
- 写书前先 `auth_login` 或 `auth_register`；token 自动存本机文件。
- 没有 MCP 客户端时，可按 `docs/API.md` 直接用 HTTP 调同一套接口，Agent 行为不变。
- 配置样例：`examples/claude_desktop_config.json`、`examples/cursor.mcp.json`、`examples/vscode.mcp.json`、`examples/openclaw.mcp.json`。

自检：`node mcp/server.mjs --selftest`（只读：health / geo / deai）。
HTTP 桥接：`node mcp/server.mjs --http 3030` → `POST http://127.0.0.1:3030/mcp`。

---

## 2. 公开只读工具（无需登录）

- `search_books { q?, genre?, status?, sort?, lang?, limit? }`：搜索公开书城，返回精简书目。
- `get_book { id, full?, lang? }`：书详情与目录；`full:true` 需作者本人 token。
- `read_chapter { id, index }`：读某一章；付费章只返回试读。
- `list_genres { lang? }`：分类与公开作品数。
- `list_authors { limit?, q? }`：公开作者、粉丝数、作品数。
- `get_rankings { by?, limit?, lang? }`：`hot/reads/words/new/updated` 排行。
- `get_latest_books { limit?, lang? }`：最近更新。
- `get_site_info { lang? }`：站点入口、语言、公开 API / OpenAPI / Feed 地址。

**AI / 开发者也可以直接调用公开 HTTP 接口**（与 MCP 同一数据源，全部无需登录）：

```
GET /api/public/site
GET /api/public/books?page=1&limit=20&genre=&status=&language=&sort=updated|new|hot|words|reads&q=
GET /api/public/search?q=
GET /api/public/books/{id}
GET /api/public/books/{id}/chapters
GET /api/public/books/{id}/chapters/{n}
GET /api/public/authors/{id}
GET /api/public/genres
GET /api/public/stats
GET /openapi.json            ← OpenAPI 3.1
GET /feed.xml /atom.xml /feed.json
```

公开接口有轻量限流与 ETag 缓存；只返回 Published 作品，不含草稿、用户隐私或密钥。

---

## 3. 工作流 A · 写一本长篇（核心，别走样）

**铁律：绝不一次调用让模型写完一章，更不要一次写完一本。** 这本书是「接单」不是「干等」。

1. **确认类型与前提**（不齐就先用 `genre` + 一句 `idea` 起步，其余让模型定）：
   - `genre`：`fantasy / mystery / romance / scifi / urban / history / horror / …`（回退 `fantasy`）
   - `idea` 一句话灵感；可选 `tone`（`cold/warm/lit/punchy`）、`pov`（`first/third`）
   - 可选硬约束（填了就一个字不许改）：`title`、`hero`、`hero2`、`blurb`
   - 目标体量：`chapters`（4–60）、`chapterWords`（≥2000，默认 2200）、`bookWords`（≥20000）
2. **排大纲**：`plan_book`（耗时 30–120 秒）。
   得到 `novelId`、`bible`（hero / world / **rule 不能破的一条规则** / chars 想要·怕·瞒·习惯动作 / threads 伏笔）、
   `beats`（每章 title / goal / cost / hook）、`synopsis`。
   先把 `beats` 给用户看一眼再开写；用户要改，就改 `beats` 或用新 `title/hero/blurb` 重新 `plan_book`。
3. **下单连写**：`start_write { novelId, chapters: N, extra? }` —— **立刻返回**，不等写：
   - 返回 `job.code`（如 `J-A401B9`）、`job.state=running`、`remainingSec`、`finishAt`、`checkAfter`
   - 同一本书已有任务在跑时**不会**起第二个，会复用返回（`reused:true`，幂等）
   - 如果用户重复要求开写，先看 `reused`，不要重复下单
4. **轮询**：`write_status { jobId }`（不传则查当前任务）。按 `checkAfter`（≈20–30s）轮询，
   看 `percent / step / chapterNow / remainingSec / msg`，用一两句话向用户报进度（带单号）。
   `step` 会走 `beats → seg1 → seg2 → seg3 → fill → save`；一章通常 2–5 分钟。
   运行期间不要因为「等太久」就重复调用 `start_write`，也不需要让用户守着。
5. **收尾**：`state=done` 后 `get_book { id, full: true }` 看 `chapterList` 与字数，
   再用 `read_chapter` 读最新一章。用户想停：`stop_write { jobId }`，**已写完的章不会丢**。
6. **润色 / 续写**：对单章跑 `scan_ai_flavor` → 若分数低于 85，用 `fix_ai_flavor` 改写后再对比分数。
   继续写更多章：再次 `start_write`（服务端自动从下一章空占位覆盖，不追加空壳）。

**写作时必须遵守的内容约束**（来自 `references/`，与服务器一致的约束在 `references/SOURCES.md`）：
- 一章 = 5 条节拍 → 分 3 段写（约 44% / 34% / 22%，多写 ~18% 抵删字）→ 去 AI 味 → 字数验收补写到 ≥2000 字。
- 一致性靠 `bible` + 每章 ≤200 字摘要滚入 `recap` + 上一章结尾 700 字；**不要把全文塞回模型**。
- 每章必须有「变化」：人物 / 关系 / 处境 / 认知至少一样和章首不同；章末收在动作或一件具体物件上。
- 想看方法论原文：`get_writing_method { topic }`，topic ∈ `longform / expand / hook / dialogue / character / outline`。

---

## 4. 工作流 B · 修改章节 / 翻译 / 发布

- **新增章节**：`create_chapter { id, title?, body? }` —— 只能改自己的书；相同标题+正文重复调用会幂等跳过。
- **修改元信息**：`update_book { id, title?, titleEn?, blurb?, blurbEn?, genre?, tags?, cover?, published?, finished? }`。
- **翻译**：`translate_book { id, lang }`，返回任务信息；译文独立存放（`en/ja/es/de/fr/pt/ru`），不覆盖中文原著，
  逐章落盘、可中断续接；公开页/API 用 `?lang=xx` 读取，作品页只对真实有译文的语言声明 hreflang。
- **发布 / 撤回**：`publish_book { id, published }`，幂等；发布后进入书城、Sitemap、RSS/Atom/JSON Feed 与公开 API。
- **分析小说**：`get_book` 拿目录/简介/章节数/评分，`read_chapter` 读关键章，再用 `get_writing_method` 对照拆解
  （人物欲望/恐惧/秘密、每章目标-代价-钩子、章末钩子类型、对话层次），输出结构化报告；不要编造未读章节的内容。

---

## 5. 工作流 C · 去 AI 味（七关）

`scan_ai_flavor { text }` → 返回 `score`（0–99 人味分）、`verdict`、各关 `gates` 命中与例句。
`fix_ai_flavor { text }` → 返回改写后 `text`、`before / after` 分数、`changes` 与修改日志。

- 判定尺：**≥85 很像人写；65–84 仍有 AI 痕迹；<65 AI 味偏重**。典型 AI 文 45 分左右，修完应到 90+。
- 七关：A 禁用词（缓缓/仿佛/一丝/五味杂陈…）B 句式套路 C 心理直述 F 段末升华 G 解释腔 P 标点纪律 等。
- 修复顺序固定：**整句 → 整分句 → 词 → 标点**；改完重新 `scan_ai_flavor` 验收，不要只看分数不看文本。
- 改写只做「减法与具体化」，别替用户新增情节；用户原文的事实、人名、伏笔一个都不能改。

---

## 6. 工作流 D · 多语言页面与 GEO/SEO

详见 `skills/geo-seo/SKILL.md` 与 `docs/GEO-SEO.md`、`docs/LANGUAGES.md`。要点先记：
- 站点按 IP 国家自动选语言（`api.ip.sb/geoip`），支持 **zh / en / es / de / fr / ja / pt / ru**；
  任何页面用 `?lang=xx` 可强制指定；`/api/geo` 返回 `{ip,country,lang,source}`。
- 每个 SSR 页面都有 `hreflang` + `x-default`、带语言的 `canonical`、`og:locale`；
  **作品页/章节页只对真实有译文正文的语言声明 hreflang 与 sitemap 条目**，不伪造英文页。
- `robots.txt` 分开设置：允许搜索引擎与 AI 搜索发现（Googlebot / Bingbot / OAI-SearchBot / ChatGPT-User /
  PerplexityBot / Claude-SearchBot 等），模型训练类爬虫（GPTBot / Google-Extended / CCBot / anthropic-ai 等）按内容授权策略默认不授权。
- Sitemap 索引 `/sitemap.xml`（别名 `/sitemap-index.xml`）拆分 pages / books / chapters / authors / genres；
  `llms.txt`、`llms-full.txt`、`/openapi.json`、`/feed.xml`、`/atom.xml`、`/feed.json` 给 AI 与聚合器读。
- 给用户展示站点入口时用 `get_site_info { lang }` 拿对应语言的链接，别手拼错。

---

## 7. 工具速查（MCP · 23 个）

| 工具 | 作用 | 登录 |
| --- | --- | --- |
| `get_site_info` | 多语言入口/公开 API/OpenAPI/Feed | 否 |
| `search_books` | 搜书城（`q/genre/status/sort/limit/lang`） | 否 |
| `get_book` | 书籍详情、目录；`full` 带 bible/beats | 否（full 需本人） |
| `read_chapter` | 读某章正文 | 否 |
| `list_genres` / `list_authors` | 分类 / 作者列表 | 否 |
| `get_rankings` / `get_latest_books` | 排行 / 最近更新 | 否 |
| `scan_ai_flavor` / `fix_ai_flavor` | 去 AI 味体检 / 修复 | 否 |
| `get_writing_method` | 读方法论 md | 否 |
| `auth_register` / `auth_login` / `whoami` | 账号 | — |
| `my_books` | 我的书 | 是 |
| `plan_book` | 开书排大纲（人物+规则+章纲） | 是 |
| `start_write` / `write_status` / `stop_write` | 后台连写、查进度、停 | 是 |
| `update_book` | 改书名/简介/标签/封面/完结/发布 | 是 |
| `create_chapter` | 新增章节（幂等） | 是 |
| `translate_book` | 翻译成指定语言 | 是 |
| `publish_book` | 发布 / 撤回（幂等） | 是 |

**限制与事实**
- 写书必须先有正式账号；游客可读、可搜、可用去 AI 味。
- 章数限制 1–60；单章目标 ≥2000 字；整本 ≥20000 字（服务端硬性下限）。
- 若 `plan_book` 返回「模型通道不可用」：原因通常是免费模型池 Key 失效或端点不可达（或该账号在网页端没配自己的模型 Key）。
  这不是用户操作错误——如实告诉用户，并建议网页端「我的 → 模型」自带 OpenAI 兼容 Key，或稍后重试；**不要编造大纲**。
- 服务器在写一章期间连接可能持续数分钟；轮询 `write_status` 而不是让 `start_write` 长等。
- MCP 不提供任何管理员能力（举报处理、下架、封禁、兑换码、审计）；这些只在网页后台用 `X-Admin-Key` 操作。

---

## 8. 目录索引

```
SKILL.md                ← 本文件
references/             ← 长篇方法论（01-longform / 02-expand / 03-hook / 04-dialogue / 05-character / 06-outline / SOURCES）
mcp/server.mjs          ← 零依赖 MCP 服务器（stdio / --http，23 工具）
mcp/README.md           ← 安装、环境变量、工具参数与返回、权限边界
skills/geo-seo/SKILL.md ← GEO/SEO + 多语言子 Skill
docs/GEO-SEO.md         ← GEO/SEO 完整做法（中文，含验证文件、IndexNow、llms.txt）
docs/GEO-SEO.en.md      ← English version
docs/LANGUAGES.md       ← 8 语言实现细节：IP 解析、hreflang、catalog、如何新增语言
docs/API.md             ← 后端 HTTP 接口参考（含公开 API / OpenAPI / Feed）
examples/               ← Claude Desktop / Cursor / VS Code / OpenClaw 的 MCP 配置样例
```
