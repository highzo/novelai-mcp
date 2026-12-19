---
name: novelai
description: 用 NovelAI（story.highzo.top）写中文长篇小说、去 AI 味、做多语言 GEO/SEO。Use when the user asks to write or continue a Chinese long-form novel, brainstorm a book outline, generate characters/beats, run a de-AI-style (去 AI 味) check or rewrite, or set up multilingual GEO/SEO (hreflang, sitemap, llms.txt, IP-based language switching) for a site. Triggers 写小说 / 开书 / 续写 / 大纲 / 人物档案 / 去 AI 味 / 人味分 / GEO / SEO / 多语言.
---

# NovelAI · AI 写小说 Skill

把 **story.highzo.top** 当成一台「下单式」的长篇写作机器：先排大纲（人物 + 规则 + 章纲），
再后台逐章写（每章 ≥2000 字，一本 ≥20000 字），写完自动过 A–G 七关去 AI 味，再验收字数。
配套一个零依赖 **MCP 服务器**（`mcp/server.mjs`，16 个工具）和一套 **GEO/SEO 多语言**做法（`skills/geo-seo/SKILL.md`）。

> 本 Skill 对 AI Agent 生效；人看的说明见 `README.md` / `README.en.md`。

---

## 0. 什么时候用

| 用户说 | 走哪条路 |
| --- | --- |
| 「帮我写一本悬疑长篇」「开一本书」「续写下一章」 | 工作流 A：`plan_book` → `start_write` → `write_status` |
| 「这段太像 AI 写的」「测一下人味分」「帮我改得像人写的」 | 工作流 B：`scan_ai_flavor` / `fix_ai_flavor` |
| 「书城有什么书」「读一下第 2 章」 | 直接调 `search_books` / `read_chapter` |
| 「给网站做多语言」「让搜索引擎/AI 搜到我」「hreflang / sitemap / llms.txt」 | `skills/geo-seo/SKILL.md` + `docs/GEO-SEO.md` |
| 「把这套能力接进 Claude / Cursor」 | `mcp/README.md` + `examples/` |

---

## 1. 接入 MCP（推荐）

要求 Node.js ≥ 18，**不需要 `npm install`**（零依赖，原生 `fetch`）。

```json
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/绝对路径/skill-publish/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- 写书前先让 Agent 调 `auth_login`（或 `auth_register`）——游客只能读，写书需要正式账号；
  token 存在 `~/.novelai-mcp-token.json`（0600）。
- 也可以用环境变量 `NOVELAI_TOKEN=<token>` 直接传 token（优先于本地文件）。
- 工具清单与每个工具的参数/返回见 `mcp/README.md`。
- 没有 MCP 客户端时，也可以直接按 `docs/API.md` 用 `curl` 调同一套 HTTP 接口，Agent 的行为不变。

自检：`node mcp/server.mjs --selftest`（只读：health / geo / deai）。
HTTP 桥接（远程/浏览器调试用）：`node mcp/server.mjs --http 3030` → `POST http://127.0.0.1:3030/mcp`。

---

## 2. 工作流 A · 写一本长篇（核心，别走样）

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
   - 同一本书已有任务在跑时**不会**起第二个，会复用返回（`reused:true`）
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

## 3. 工作流 B · 去 AI 味（七关）

`scan_ai_flavor { text }` → 返回 `score`（0–99 人味分）、`verdict`、各关 `gates` 命中与例句。
`fix_ai_flavor { text }` → 返回改写后 `text`、`before / after` 分数、`changes` 与修改日志。

- 判定尺：**≥85 很像人写；65–84 仍有 AI 痕迹；<65 AI 味偏重**。典型 AI 文 45 分左右，修完应到 90+。
- 七关：A 禁用词（缓缓/仿佛/一丝/五味杂陈…）B 句式套路 C 心理直述 F 段末升华 G 解释腔 P 标点纪律 等。
- 修复顺序固定：**整句 → 整分句 → 词 → 标点**；改完重新 `scan_ai_flavor` 验收，不要只看分数不看文本。
- 改写只做「减法与具体化」，别替用户新增情节；用户原文的事实、人名、伏笔一个都不能改。

---

## 4. 工作流 C · 多语言页面与 GEO/SEO

详见 `skills/geo-seo/SKILL.md` 与 `docs/GEO-SEO.md`、`docs/LANGUAGES.md`。要点先记：
- 站点按 IP 国家自动选语言（`api.ip.sb/geoip`），支持 **zh / en / es / de / fr / ja / pt / ru**；
  任何页面用 `?lang=xx` 可强制指定；`/api/geo` 返回 `{ip,country,lang,source}`。
- 每个 SSR 页面都有一整套 `hreflang` + `x-default`、带语言的 `canonical`、`og:locale`；
  `sitemap.xml` 每页每语言各一条 `<url>`；`llms.txt` 给 AI 爬虫读；`robots.txt` 显式欢迎 GPTBot / PerplexityBot / ClaudeBot 等。
- 给用户展示站点入口时用 `get_site_info { lang }` 拿对应语言的链接，别手拼错。

---

## 5. 工具速查（MCP）

| 工具 | 作用 | 登录 |
| --- | --- | --- |
| `get_site_info` | 多语言入口/公开页面/接口清单 | 否 |
| `search_books` | 搜书城（`q/genre/status/sort/limit/lang`） | 否 |
| `get_book` | 书籍详情、目录；`full` 带 bible/beats | 否（full 需本人） |
| `read_chapter` | 读某章正文 | 否 |
| `scan_ai_flavor` / `fix_ai_flavor` | 去 AI 味体检 / 修复 | 否 |
| `get_writing_method` | 读方法论 md | 否 |
| `auth_register` / `auth_login` / `whoami` | 账号 | — |
| `my_books` | 我的书 | 是 |
| `plan_book` | 开书排大纲（人物+规则+章纲） | 是 |
| `start_write` / `write_status` / `stop_write` | 后台连写、查进度、停 | 是 |
| `update_book` | 改书名/简介/标签/封面/完结 | 是 |

**限制与事实**
- 写书必须先有正式账号；游客可读、可搜、可用去 AI 味。
- 章数限制 1–60；单章目标 ≥2000 字；整本 ≥20000 字（服务端硬性下限）。
- 若 `plan_book` 返回「模型通道不可用」：原因通常是免费模型池 Key 失效或端点不可达（或该账号在网页端没配自己的模型 Key）。
  这不是用户操作错误——如实告诉用户，并建议网页端「我的 → 模型」自带 OpenAI 兼容 Key，或稍后重试；**不要编造大纲**。
- 服务器在写一章期间连接可能持续数分钟；轮询 `write_status` 而不是让 `start_write` 长等。

---

## 6. 目录索引

```
SKILL.md                ← 本文件
references/             ← 长篇方法论（01-longform / 02-expand / 03-hook / 04-dialogue / 05-character / 06-outline / SOURCES）
mcp/server.mjs          ← 零依赖 MCP 服务器（stdio / --http）
mcp/README.md           ← 安装、环境变量、工具参数与返回
skills/geo-seo/SKILL.md ← GEO/SEO + 多语言子 Skill
docs/GEO-SEO.md         ← GEO/SEO 完整做法（中文，含验证文件、IndexNow、llms.txt）
docs/GEO-SEO.en.md      ← English version
docs/LANGUAGES.md       ← 8 语言实现细节：IP 解析、hreflang、catalog、如何新增语言
docs/API.md             ← 后端 HTTP 接口参考
examples/               ← Claude Desktop / Cursor / VS Code 的 MCP 配置样例
```
