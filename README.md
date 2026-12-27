# aihumanstory · AI 写小说 Skill + MCP

给 AI Agent 用的 **长篇小说写作 Skill**、**去 AI 味引擎**、**零依赖 MCP 服务器**，以及一套可复用的 **多语言 GEO/SEO** 方案。
线上站点：**https://story.highzo.top**（免费写、免费读、不签约）。

[English](./README.en.md) · [日本語](./docs/i18n/ja.md) · [Deutsch](./docs/i18n/de.md) · [Français](./docs/i18n/fr.md) · [Español](./docs/i18n/es.md) · [Português](./docs/i18n/pt.md) · [Русский](./docs/i18n/ru.md)

---

## 这个仓库有什么

| 目录 | 内容 |
| --- | --- |
| [`SKILL.md`](./SKILL.md) | **主 Skill**（Agent Skills 格式，带 frontmatter）。写小说 / 去 AI 味 / 多语言的完整工作流 |
| [`skills/geo-seo/SKILL.md`](./skills/geo-seo/SKILL.md) | **GEO/SEO 子 Skill**：多语言、hreflang、sitemap、llms.txt、IndexNow、站长验证 |
| [`mcp/server.mjs`](./mcp/server.mjs) | **MCP 服务器**：零依赖（Node ≥ 18 原生 `fetch`），stdio + 可选 HTTP，31 个工具 |
| [`references/`](./references) | 长篇写作方法论：一章骨架、凑字六加法、章末钩子十三式、对话四层、人物档案、长篇结构（MIT 来源，见 `SOURCES.md`） |
| [`docs/GEO-SEO.md`](./docs/GEO-SEO.md) | GEO/SEO 完整做法（中文）：IP 判语言、SSR、hreflang、sitemap、llms.txt、验证文件、IndexNow |
| [`docs/GEO-SEO.en.md`](./docs/GEO-SEO.en.md) | 同上，英文 |
| [`docs/LANGUAGES.md`](./docs/LANGUAGES.md) | 8 语言实现细节 + 如何新增一门语言 |
| [`docs/API.md`](./docs/API.md) | 后端 HTTP 接口参考（MCP 底层调的就是这些） |
| [`examples/`](./examples) | Claude Desktop / Cursor / VS Code / OpenClaw 的 MCP 配置样例 |

---

## 快速开始（MCP）

**前置**：Node.js ≥ 18。**不需要 `npm install`**，没有第三方依赖。

```jsonc
// Claude Desktop: ~/Library/Application Support/Claude/claude_desktop_config.json (macOS)
// 或 %APPDATA%\Claude\claude_desktop_config.json (Windows)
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

Cursor / VS Code / 其它客户端配置见 [`examples/`](./examples)，说明见 [`mcp/README.md`](./mcp/README.md)。

启动后直接跟 Agent 说：

> 「用悬疑类型开一本书，灵感是『一座只在雨天出现的钟楼』，先给我看大纲。」
> 「把这个大纲写成前两章。」「查一下进度。」「把第 1 章过一遍去 AI 味，低于 85 分就修。」

Agent 会按 `SKILL.md` 的流程调用：`/auth_login` → `plan_book` → `start_write` → `write_status`（轮询）→ `read_chapter` / `scan_ai_flavor`。

### 账号与 Token

- **读、搜、去 AI 味**：不需要账号。
- **写书（排大纲 / 连写 / 改书）**：需要正式写作账号（游客被服务端拒绝，`code=login_required`）。
  在对话里让 Agent 调 `auth_login` 或 `auth_register` 即可，token 自动存到 `~/.aihumanstory-mcp-token.json`（权限 0600）。
- 也可以用环境变量 `AIHUMANSTORY_TOKEN`（优先于本地文件）；`AIHUMANSTORY_TOKEN_FILE` 可改存储路径。
- 服务端**不会**把密码哈希回传给客户端（`publicUser` 已剥离）。

自检（只读 health / geo / deai）：

```bash
node mcp/server.mjs --selftest
```

HTTP 桥接（远程部署或调试）：

```bash
node mcp/server.mjs --http 3030      # POST http://127.0.0.1:3030/mcp (JSON-RPC 2.0) · GET /healthz
```

---

## MCP 工具一览（31 个）

| 工具 | 作用 | 需登录 |
| --- | --- | --- |
| `get_site_info` | 多语言入口链接、支持语言、公开页面、API 清单 | 否 |
| `search_books` | 搜书城：`q / genre / status / sort(hot·updated·new·collect·read·words) / lang / limit` | 否 |
| `get_book` | 书籍详情 + 目录；`full:true` 附 `bible`（人物/规则/伏笔）与 `beats`（章纲） | 否；full 仅作者本人 |
| `read_chapter` | 读某一章全文 | 否 |
| `scan_ai_flavor` | 去 AI 味体检：0–99 分、结论、各关命中与例句 | 否 |
| `fix_ai_flavor` | 去 AI 味改写：改写文本、前后分数、修改日志 | 否 |
| `get_writing_method` | 读方法论：`longform / expand / hook / dialogue / character / outline` | 否 |
| `auth_register` | 注册正式写作账号并保存 token | — |
| `auth_login` | 登录并保存 token | — |
| `whoami` | 当前账号、`canWrite` | — |
| `my_books` | 我的书列表 | 是 |
| `plan_book` | 开新书只排大纲：人物档案 + 不能破的规则 + 章纲 + 梗概 | 是 |
| `start_write` | 下单连写 N 章：立即返回单号/剩余秒数/建议轮询间隔；同书重复下单自动复用 | 是 |
| `write_status` | 查任务进度（`percent/step/chapterNow/remainingSec/state`）；不传 `jobId` 查当前任务 | 是 |
| `stop_write` | 停止任务，已写完的章不丢 | 是 |
| `update_book` | 改书名/英文名/简介/类型/标签/封面/发布/完结 | 是 |
| `list_genres` | 分类与公开作品数（公开只读） | 否 |
| `list_authors` | 公开作者、粉丝数、作品数（公开只读） | 否 |
| `get_rankings` | 排行榜：`hot / reads / words / new / updated`（公开只读） | 否 |
| `get_latest_books` | 最近更新的公开作品（公开只读） | 否 |
| `create_chapter` | 给自己的书新增章节；相同标题+正文重复提交幂等跳过 | 是 |
| `translate_book` | 翻译成 `en/ja/es/de/fr/pt/ru`，译文独立存放不覆盖原著 | 是 |
| `publish_book` | 发布到书城 / 撤回草稿（幂等；不含任何管理员能力） | 是 |
| `get_collections` | 书城五大栏目与实时数量（开放小说 / 经典故事 / 原创小说 / 短故事 / 笑话） | 否 |
| `list_stories` | 浏览经典故事与短故事：`collection / type / country / age / q / mode=compact` | 否 |
| `get_story` | 单篇故事全文、分段、寓意、出处、版权、朗读时长 | 否 |
| `random_story` | 机器人随机讲故事：`type / collection / durationMax / exclude` | 否 |
| `list_jokes` | 浏览笑话库：`type / q / age / mode=compact` | 否 |
| `random_joke` | 机器人随机讲笑话：`type / exclude` | 否 |
| `search_web` | 全网搜索（真实抓取 + AI 基于真实来源归纳，标注来源与版权，不复制全文） | 否 |
| `knowledge_query` | 故事知识库问答：跨小说 / 故事 / 笑话检索，可附来源 | 否 |

每个工具的参数与返回示例见 [`mcp/README.md`](./mcp/README.md)；底层接口见 [`docs/API.md`](./docs/API.md)。

---

## 长篇写作是怎么跑的

1. **排大纲**（`/api/ai/book`）：人物档案（想要 / 怕 / 瞒 / 习惯动作）+ 这个世界**不能破的一条规则** + N 章章纲（goal / cost / hook）。此时不写正文。
2. **下单连写**（`/api/write/start`）：立即返回任务号 `J-XXXXXX` 与 `remainingSec`，后台逐章写。
3. **一章 = 5 条节拍 → 3 段（44% / 34% / 22%，多写 18% 抵删字）→ 去 AI 味 → 字数验收补写**。绝不让模型一次写完一章。
4. **一致性**：`bible` + 每章 ≤200 字摘要滚进 `recap` + 上一章结尾 700 字；不把全文塞回模型。
5. **去 AI 味**：A–G 七关，0–99 分，能真的改写；典型 AI 文 45 分左右，修完 90+。
6. **硬指标**：一章 ≥ 2000 字，一本 ≥ 20000 字；末章空占位覆盖不追加。

详细方法论在 [`SKILL.md`](./SKILL.md) 与 [`references/`](./references)。

---

## 多语言与 GEO/SEO

支持 **8 种语言**：`zh` 简体中文 · `en` English · `es` Español · `de` Deutsch · `fr` Français · `ja` 日本語 · `pt` Português · `ru` Русский。

- **按 IP 自动选语言**：`api.ip.sb/geoip` 判国家 → 映射语言（`CN/HK/MO/TW/SG/MY→zh`、`DE/AT/CH…→de`、`FR/BE…→fr`、`JP→ja`、`ES/MX…→es`、`PT/BR…→pt`、`RU/BY/KZ…→ru`，其余默认 **en**）；`ip-api.com`、`ipinfo.io` 兜底，缓存 24h。
- 优先级：`?lang=` → cookie `lang` → IP → `Accept-Language` → `en`。任何页面加 `?lang=de` 即可切换。
- `GET /api/geo` → `{"ip":"…","country":"DE","lang":"de","source":"ip:DE"}`。
- 每个 SSR 页面：8 个 `hreflang` + `x-default`、按语言区分的 `canonical`、`og:locale`、`<html lang dir>`。
- `sitemap.xml`：每页 × 每语言各一条 `<url>`，附带全量 `xhtml:link`。
- `llms.txt`：写给 AI 爬虫的说明（是什么、费用与权利、语言、页面、如何引用）。
- `robots.txt`：显式放行 GPTBot / OAI-SearchBot / ChatGPT-User / PerplexityBot / ClaudeBot 等。
- 验证文件已上线：`/baidu_verify_codeva-iUVBU9oRD0.html`、`/google391bc9455b781714.html`；IndexNow key：`/indexnow-key.txt`。

完整操作见 **[`docs/GEO-SEO.md`](./docs/GEO-SEO.md)**（[English](./docs/GEO-SEO.en.md)），语言实现见 [`docs/LANGUAGES.md`](./docs/LANGUAGES.md)。

---

## 书币、付费章节与内容治理（第四阶段）

站点不接真实支付，只做站内「书币」闭环，接口细节见 [`docs/API.md`](./docs/API.md) 第 5 节：

- **书币**：新用户见面礼 100；每日签到 +10；后台生成的兑换码 `NVL-XXXX-XXXX`（一次性）。
- **付费章节**：作者可给单章定价 0–999 书币（0 = 免费）；读者单章解锁永久有效，或开通会员（30 书币 / 30 天）全站畅读。单章解锁作者得 **70%**，打赏（1–5000）作者得 **90%**，会员费归平台。
- **授权协议**：每本书可选 `arr` / `cc-by-nc` / `cc-by` / `cc0`，会出现在书页、公开 API、SSR 与 `llms-full.txt` 的 `License:` 行。
- **付费保护**：未解锁的付费章节在 `/api/novels/{id}`、`/api/novels/{id}/chapters/{idx}`、公开 API、SSR 书页/章节页里都只给试读（`preview`），绝不返回正文；JSON-LD 标 `isAccessibleForFree:false`。
- **治理**：读者可举报作品 / 章节 / 评论 / 作者；管理后台（请求头 `X-Admin-Key`，密钥在服务器 `data/admin.key`）可看概览、处理举报（忽略 / 警告 / 下架 / 恢复 / 删评论 / 删作品 / 封禁）、封禁用户（自动下架其公开作品）、生成兑换码、查看审计日志。

---

## 不用 MCP 也行：直接调 HTTP

```bash
# 1) 注册（拿到 token）
TOKEN=$(curl -s https://story.highzo.top/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"写手甲","account":"writer001","password":"your-password"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

# 2) 排大纲
curl -s https://story.highzo.top/api/ai/book -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"genre":"mystery","idea":"一座只在雨天出现的钟楼","chapters":2,"chapterWords":2000,"bookWords":20000}'

# 3) 下单连写 1 章（立刻返回 job）
curl -s https://story.highzo.top/api/write/start -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"novelId":"n_xxxx","chapters":1}'

# 4) 轮询进度 / 当前任务
curl -s https://story.highzo.top/api/write/job/j_xxxx -H "Authorization: Bearer $TOKEN"
curl -s https://story.highzo.top/api/write/current -H "Authorization: Bearer $TOKEN"

# 5) 去 AI 味（无需登录）
curl -s https://story.highzo.top/api/deai/fix -H 'Content-Type: application/json' \
  -d '{"text":"夜很深了，他缓缓地走进了房间，心中充满了无尽的复杂情绪。"}'
```

给写书留足时间：服务端单章通常 2–5 分钟，`start_write` 立即返回，别用长请求硬等。

---

## 自测与部署提示（维护者）

- 本站是 Go 单二进制（零第三方依赖）+ 同源托管的 H5 构建产物；数据在单文件 `data/novel.json`，每天自动备份。
- 写一章 2–5 分钟，反向代理 `proxy_read_timeout` 必须 ≥ 900s，且要在反代后正确传 `X-Real-IP` / `X-Forwarded-For`（IP 判语言依赖它）。
- App 进页面链接一律带 `?app=1`，否则宽屏会被 SSR 导流到 `/welcome`。
- 未知路径必须真 404，不要 fallback 到首页。
- 模型免费池的 Key 在 `data/serverkeys.json`（不随仓库分发）。Key 失效时 `plan_book` 会返回「模型通道不可用」，不会静默编造大纲。

---

## 许可

- 代码与文档：**MIT**（见 [`LICENSE`](./LICENSE)）。
- `references/` 的方法论提炼自 [PenglongHuang/chinese-novelist-skill](https://github.com/PenglongHuang/chinese-novelist-skill)（MIT），详见 [`references/SOURCES.md`](./references/SOURCES.md)。
- 「去 AI 味」「长篇引擎」的原始实现版权归本项目作者；允许商用与修改，请保留版权声明。
