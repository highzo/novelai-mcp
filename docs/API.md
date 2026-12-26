# HTTP API 参考

Base：`https://story.highzo.top`（自建部署换成自己的域名）。
除特别标注外：请求/响应都是 `application/json; charset=utf-8`；写操作的错误格式 `{"error":"说明"}`，需要前端跳转登录的错误额外带 `"code"`（如 `login_required`）。

鉴权：`Authorization: Bearer <token>`。token 来自 `/api/auth/guest`（游客，只读）、`/api/auth/register`、`/api/auth/login`。

> MCP 服务器（`mcp/server.mjs`）就是下面这些接口的封装。

---

## 1. 公开接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | `{ok, service, freeChannels, users}` |
| GET | `/api/geo` | `{ip, country, lang, source}`；`source ∈ query/cookie/ip:XX/accept-language/default` |
| GET | `/api/novels?q=&genre=&status=&sort=` | 书城列表；`status ∈ all/serial/done`，`sort ∈ hot(默认)/updated/recent/new/collect/words/read` |
| GET | `/api/novels/{id}` | `{novel}`；`?full=1` 且是作者本人时带 `bible`、`beats` |
| GET | `/api/novels/{id}/chapters/{idx}` | `{chapter:{id,title,body,words,…}, index, total}`；`idx` 从 0 开始 |
| GET | `/api/novels/{id}/comments` | 评论列表 |
| GET | `/api/models` | 可用模型列表（不含 key） |
| POST | `/api/deai/scan` | 入参 `{text}`；返回 0–99 分与七关命中（见下） |
| POST | `/api/deai/fix` | 入参 `{text}`；返回改写文本与前后分数 |

### POST /api/deai/scan 返回

```json
{
  "score": 54, "words": 34, "chars": 34, "paras": 1, "avgSent": 16, "dialogueRatio": 0,
  "gates": [{ "id": "A", "count": 3, "items": [{ "gate": "A", "from": "缓缓", "to": "", "ctx": "他缓缓地走进了房间" }] }],
  "totalHits": 3, "tier1": 3, "sentenceEnd": 0
}
```

### POST /api/deai/fix 返回

```json
{
  "text": "他走进了房间，嘴角上扬。", "before": 54, "after": 99, "changes": 4,
  "words": 12, "trimRatio": 0.65,
  "log": [{ "gate": "A", "from": "缓缓地", "to": "（删）" }]
}
```

> 修复顺序固定为 整句 → 整分句 → 词（长词优先，避免「缓缓」把「缓缓地」删成「地」）→ 标点。

---

## 2. 账号

| 方法 | 路径 | 入参 | 返回 |
| --- | --- | --- | --- |
| POST | `/api/auth/guest` | 无（带已有 token 会复用） | `{token, user, prefs}` |
| POST | `/api/auth/register` | `{name, account, password}`（name ≤20 字，account ≥4 无空格，pwd ≥6） | `{token, user, prefs}`；已存在账号 → 409 `code=account_taken` |
| POST | `/api/auth/login` | `{account, password}` | `{token, user, adopted, prefs}`；错误 → 401 `code=bad_credentials` |
| POST | `/api/auth/logout` | — | `{ok:true}` |
| GET | `/api/me` | — | `{user, prefs}` |
| PATCH | `/api/me` | `{name?, bio?, handle?, avatar?}` | `{user}` |

- `user` 结构：`{id, name, handle, avatar, bio, account, phone, guest, createdAt}` —— **不包含 password**（服务端 `publicUser` 已剥离哈希）。
- 游客 `guest:true`：可以浏览、评论、点赞、收藏、读；调用写作接口返回 `403 {"error":"login required to write","code":"login_required"}`。
- 注册时如果带着游客 token，会**原地转正**（ID/token 不变，书保留）。登录时会把当前游客设备上写的书并入账号。

---

## 3. 写作（需正式账号 token）

### POST `/api/ai/book` — 开书排大纲（不写正文）

```jsonc
{
  "genre": "mystery",          // 必填，类型代码
  "idea": "一座只在雨天出现的钟楼", // 可选
  "tone": "cold", "pov": "third",
  "chapters": 10, "chapterWords": 2200, "bookWords": 20000,
  "title": "", "hero": "", "hero2": "", "blurb": ""  // 填了就是硬约束
}
```

成功（通常 30–120 秒）：

```json
{
  "demo": false, "model": "agnes-3.0-flash", "novel": { "id": "n_…", "title": "…", "bible": {}, "beats": [] },
  "synopsis": "…", "beats": [{ "title": "…", "goal": "…", "cost": "…", "hook": "…" }],
  "bible": { "hero": "…", "world": "…", "rule": "…", "chars": [], "threads": [], "recap": "" },
  "chapterWords": 2200, "bookWords": 20000, "chapters": 10
}
```

模型不可用：`{"demo": true, "reason": "Post \"https://…\": dial tcp …: connection refused", "chapters": 10}`，**不会创建书**。

### POST `/api/ai/outline` — 单章灵感到大纲 + 第一章（旧接口，网页端新书用）

入参 `{genre, idea, tone?, pov?, length?}`；返回 `{demo, title, titleEn, logline, hero, world, acts, tags, chapterTitle, chapterBody, deai}`。

### 其他 AI 生成

| 路径 | 入参 | 用途 |
| --- | --- | --- |
| POST `/api/ai/chapter` | `{novelId, chapterIndex, genre?, title?, hint?}` | 生成/续写某一章（同步长请求，网页端单章重写用） |
| POST `/api/ai/section` | 段落生成（需登录） | 内置分段接口 |
| POST `/api/ai/polish` | `{text}` | 润色 |
| POST `/api/ai/test` | `{base, model, key}` 或 `{id}` | 测试模型连通性（100–300s 超时） |
| POST `/api/ai/model-list` | `{base, key}` | 拉远端模型列表 |

### POST `/api/write/start` — 下单连写（异步）

```jsonc
{ "novelId": "n_…", "chapters": 1, "extra": "" }   // chapters 1–60
```

立即返回（不等待写完）：

```json
{
  "job": {
    "id": "j_…", "code": "J-A401B9", "novelId": "n_…", "state": "running",
    "total": 1, "done": 0, "chapterNow": 1, "words": 0, "targetWords": 20000,
    "step": "beats", "percent": 0, "remainingSec": 180, "elapsedSec": 0,
    "checkAfter": 23, "perChapterSec": 160, "msg": "准备写第 1 章", "error": "",
    "startedAt": 1797650000, "finishAt": 1797650180, "updatedAt": 1797650000
  },
  "message": "…", "reused": false, "throttled": false
}
```

- 同书已有 `running` 任务 → 返回同一个 job 并 `reused: true`，不会起第二个。
- `state ∈ running | done | stopped | error`；`step ∈ beats | seg1 | seg2 | seg3 | fill | save`。
- 每章 ≥2000 字，通常 2–5 分钟。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/write/job/{id}` | `{job}`（同上结构） |
| GET | `/api/write/current` | 当前账号正在跑的任务 `{job}` 或 `{job:null}` |
| POST | `/api/write/stop/{id}` | `{ok:true}`；已写完的章保留 |
| GET | `/api/novels/{id}/progress` | 某本书的进度摘要 |

---

## 4. 书籍管理（需正式账号 token，且只能改自己的书）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/mine` | 我的书 `{novels:[…]}`（不含正文） |
| POST | `/api/novels` | 建书：`{title*, titleEn?, blurb?, blurbEn?, genre?, tags?, cover?, chapters?, bible?, beats?, targetWords?, targetChapters?, demo?}` → `{novel}` |
| PATCH | `/api/novels/{id}` | 改元信息：`title/titleEn/blurb/blurbEn/genre/tags/cover/published/finished/license` → `{novel}` |
| DELETE | `/api/novels/{id}` | 删除 → `{ok:true}`，非本人 404 |
| POST | `/api/novels/{id}/chapters` | 新增章 `{title, body}` |
| PUT | `/api/novels/{id}/chapters/{idx}` | 保存某章（覆盖） |
| DELETE | `/api/novels/{id}/chapters/{idx}` | 删章 |
| POST | `/api/novels/{id}/like` | 切点赞（需登录，游客也可） |
| POST | `/api/novels/{id}/collect` | 切收藏 |
| POST | `/api/novels/{id}/read` | 记阅读进度 |
| POST | `/api/novels/{id}/comments` | 发评论 `{text}` |

### 多语言正文翻译（需正式账号 token，且只能翻自己的书）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/novels/{id}/translate` | 入参 `{lang}`（`en/ja/es/de/fr/pt/ru`），返回 `{job}`；同书同语种已有运行中任务直接复用 |
| GET | `/api/translate/job/{id}` | `{job}`：`state ∈ running\|done\|stopped\|error`，带 `done/total/percent/remainingSec` |
| POST | `/api/translate/stop/{id}` | 停止任务，**已译章节保留**（每译完一章即落盘） |

译本存放在作品 `translations.{lang}`（`title/blurb/chapters[]`），**原著字段不动**；`GET /api/novels/{id}?full=1` 会返回 `translations` 概况与 `translationTargets`。
公开 API `GET /api/public/books/{id}?lang=en` 返回译文标题/简介/章节正文（无译文回退原文），并带 `translations`（各语种已译章数/更新时间）。

`cover` 支持渐变代号 `#a|#b|首字` 或 `/covers/cv_xxx.jpg`。
`POST /api/upload/cover`（需正式账号，multipart）：上传封面，大小上限 **102400 字节**。

### 作者与读者（第三阶段）

作者系统：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/authors/{key}` | 作者主页：`{author, works, following, isSelf}`；`author` 含 `followers/works/words/reads/likes/ratingAvg` |
| POST | `/api/authors/{key}/follow` | 关注/取关（不能关注自己）→ `{following, followers}`；首次关注后旧章节不算「新」 |
| GET | `/api/me/following` | 我关注的作者（带各自最近更新 `latest`） |
| GET | `/api/me/feed` | 关注动态 `{items, total, unread, seenAt}`；每条带 `unread` |
| POST | `/api/me/feed/seen` | 把动态标为已读 → `{ok, seenAt}` |

读者系统：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/novels/{id}/rating` | 打分 `{score:1..5}` → `{rating:{average,count,mine}, ratingAvg, ratingCount, myRating}`；不能给自己作品打分 |
| POST | `/api/novels/{id}/comments` | 发评论 `{text, replyOf?}` → `{comment}`（含 `avatar/liked/mine`） |
| POST | `/api/novels/{id}/comments/{cid}/like` | 评论点赞/取消 → `{liked, likes}` |
| DELETE | `/api/novels/{id}/comments/{cid}` | 删除评论（评论作者或书作者） |
| GET | `/api/me/history` | 阅读历史（按最近阅读倒序）：`{items:[{novelId,title,chapterNo,chapterTitle,readAt,…}]}` |
| GET | `/api/me/bookshelf` | 我的书架（收藏，按收藏时间倒序）：`{items:[…novel view + collectedAt]}` |

- 书籍视图（`/api/novels/{id}` 及列表）新增 `authorKey`、`ratingAvg`、`ratingCount`、`myRating`、`following`。
- 公开 API `GET /api/public/books/{id}` 新增 `rating:{average,count}`，`author.followers`；`/api/public/authors/{id}` 新增 `followers`。
- 作者页 `/author/{key}` 与作品页 `/book/{id}` 的 SSR/JSON-LD 已输出评分（`aggregateRating`）与粉丝数。

---

## 5. 书币、付费章节与内容治理（第四阶段）

系统内「书币」为站内虚拟点数，**未接真实支付通道**：只能通过见面礼、签到、兑换码获得；没有提现。

### 经济规则

| 项 | 规则 |
| --- | --- |
| 新用户见面礼 | 100 书币（首次查钱包时自动记一笔 `welcome`） |
| 每日签到 | +10 书币（每天一次） |
| 兑换码 | 后台生成 `NVL-XXXX-XXXX`，一次性使用，面额由管理员定 |
| 会员（VIP） | 30 书币 / 30 天；会员期内全站付费章节畅读；到期按剩余时间续 30 天 |
| 章节解锁 | 作者定价 0–999 书币/章（0 = 免费）；读者单章解锁一次性买断、永久有效；**作者得 70%**（向下取整） |
| 打赏 | 1–5000 书币；**作者得 90%**（向下取整）；不能给自己打赏 |
| 会员费 | 归平台，不入作者账 |

### 钱包与支付

| 方法 | 路径 | 入参 | 返回 |
| --- | --- | --- | --- |
| GET | `/api/wallet` | — | `{coins, earned, spent, vipUntil, isVip, vip:{price:30, days:30}, checkin:{available, reward:10, today}, txs:[…最近 30 条]}` |
| POST | `/api/wallet/checkin` | — | 钱包视图 + `{got, already}`；当日重复签到 `already:true, got:0` |
| POST | `/api/wallet/redeem` | `{code}` | 钱包视图 + `{redeemed}`；不存在 → 404，已用 → 409 |
| POST | `/api/vip/subscribe` | — | 钱包视图 + `{subscribed:true}`；余额不足 → 402 `{error, code:"insufficient_coins", need:30}` |
| POST | `/api/novels/{id}/chapters/{idx}/unlock` | — | `{ok, charged, coins, authorShare}`；已解锁 / 是作者本人 / 会员期内 `charged:0`；余额不足 → 402 `{code:"insufficient_coins", need, coins}` |
| POST | `/api/novels/{id}/tip` | `{amount}` | `{ok, coins, authorShare, tips, tipCount}`；金额越界/自赏 → 400；余额不足 → 402 |
| PATCH | `/api/novels/{id}/chapters/{idx}/price` | `{price}`（0–999） | `{ok, price, chapter, paidChapters}`；仅作者本人 |

`txs` 每条：`{id, kind, direction:"in"|"out", amount, note, novelId?, chapterId?, at, …}`，`kind ∈ welcome | checkin | redeem | vip | unlock | tip | unlock_income | tip_income`。
`GET /api/stats` 新增 `coins / earned / isVip / vipUntil`。

### 授权协议与付费章节可见性

- `license` 取值：`arr`（保留所有权利，默认）/ `cc-by-nc` / `cc-by` / `cc0`，在 `PATCH /api/novels/{id}` 设置。
- 书籍视图新增：`license、paidChapters、freeToRead、tips、tipCount、unlocks、takenDown`；章节项新增 `price、locked`。**未解锁付费章在 `view` 里不带 `body`**，只有 `full=1` 的作者本人能拿到正文。
- `GET /api/novels/{id}/chapters/{idx}` 命中未解锁付费章时返回：
  `{chapter:{id,title,price,locked:true,preview,words,updatedAt}, locked:true, price}`，**无 body**。
- 公开 API：`GET /api/public/books/{id}` 返回 `{book, license:{id,name,note}}`，`book` 新增 `freeToRead、paidChapters、license、tips、tipCount`；`/chapters` 每项含 `price、free、locked`；`/chapters/{n}` 未解锁时只给 `preview`、无 `body`，响应带 `Cache-Control: no-store`（是否解锁与请求者 token 有关）。
- SSR 书籍页对未解锁付费章只输出试读卡片；章节页只输出试读框；JSON-LD 付费章 `isAccessibleForFree:false`，只有全书免费才给 `offers`；`/llms-full.txt` 付费章标 `[paid]`，每本列出 `License:`。

### 举报

| 方法 | 路径 | 入参 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/novels/{id}/report` | `{targetType:"novel" \| "chapter" \| "comment" \| "author", commentId?, chapterIndex?, reason, detail?}` | 登录后可提交；同人对同一目标未处理举报自动去重；不能举报自己的作品/评论 → 400 |

`reason ∈ spam | abuse | plagiarism | illegal | adult | other`。

### 管理后台（需 `X-Admin-Key` 请求头）

管理密钥优先取环境变量 `ADMIN_KEY`，否则读取 `data/admin.key`（不存在时自动生成 48 位十六进制并写入，权限 0600）。无密钥/密钥错误 → `403 {code:"admin_required"}`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/session` | 校验密钥 `{ok, service:"novelai-admin", time}` |
| GET | `/api/admin/overview` | `{users, novels, reports, economy, generatedAt}` |
| GET | `/api/admin/reports?status=open \| all \| done` | 举报队列（带 `novel/comment/authorUser` 摘要） |
| POST | `/api/admin/reports/{id}/resolve` | `{action, note}`；`action ∈ dismiss \| warn_author \| takedown \| restore \| delete_novel \| delete_comment \| ban_author`；已处理 → 409 |
| GET | `/api/admin/users?q=` | 用户列表（`banned/banReason/vipUntil/books/publicBooks/coins/earned`） |
| POST | `/api/admin/users/{id}/ban` | `{banned, reason}`；封禁会连带下架其全部公开作品；**解封不自动恢复** |
| GET | `/api/admin/novels?q=` | 作品列表（含 `published/takenDown/paidChapters/tips/unlocks/openReports`） |
| POST | `/api/admin/novels/{id}/takedown` | `{on, note}`；下架后公开页/公开接口/SSR 立即 404，作者仍可见并带 `takenDownNote` |
| GET | `/api/admin/codes` | 兑换码列表（含 `usedBy/usedAt`） |
| POST | `/api/admin/codes` | `{count:1..50, coins}` → 生成兑换码 `{codes:[{code, coins,…}]}` |
| GET | `/api/admin/audit?limit=` | 操作审计 `{items:[{id, action, targetType, targetId, detail, at}], total}`（保留最近 1000 条） |

被举报/下架/封禁相关规则：
- `target.takedown` 判定：`Published && !TakenDown` 才算公开（书城、公开页、公开 API、sitemap、llms 全部过滤）。
- 封禁账号：调用 `authed/writer` 接口与登录均返回 `403 {code:"banned"}`；其 token 在公开接口里视同未登录。
- 下架期间作者本人 `GET /api/novels/{id}` 仍可打开并看到 `takenDown:true` 与 `takenDownNote`。

---

## 5B. 创作透明度、质量与数据一致性（第二轮）

### 统一公开统计

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/stats` | 公开统计 `{publicBooks, chapters, words, featured, ongoing, finished, paidBooks, byLanguage, generatedAt}`；首页、图书馆、公开 API 均使用同一 `isPublicNovel = Published && !TakenDown` 口径 |

### 创作方式与语言分层

- 每本书有独立永久 `id`（如 `n_e28e1a6f75e9232c`）；不同作者允许同名作品；`creationMode ∈ ai \| ai-assisted \| human \| ai-agent`（默认 `ai-assisted`，演示书 `ai`）如实标注创作方式，公开书页与公开 API 展示 `creationMode/creationLabel`，不把 AI 作品伪装成人工原创。
- `originalLang` 是原著语言（默认 `zh`），与 `translations`（各语种独立译文）分离；译文永不覆盖原著。
- `PATCH /api/novels/{id}` 新增可改字段 `creationMode`、`originalLang`、`license`、`featured`。
- 书籍视图与公开书籍（`GET /api/public/books/{id}`）新增 `creationMode`、`creationLabel`、`originalLang`、`grade`；单本公开详情另带 `related`（同分类/同作者的相关作品推荐）。

### 作品质量等级与完整性检查

- `grade` 由章节数据自动推导：`draft`（草稿：仅标题/创意）→ `preview`（预览：有简介与第一章）→ `serial`（连载：≥2 章且达标字数）→ `finished`（完结：作者手标或达目标章数）→ `featured`（精品：编辑/作者确认）。仅作标签，不阻断发布。
- `POST /api/novels/{id}/quality-check`（作者本人）运行 7 项完整性检查并落盘得分，`GET /api/novels/{id}/quality` 读取报告，返回 `{report:{score, grade, items:[7 项], advice, checkedAt}}`。
  七项：明确主线、人物前后一致、章节不重复、情节逻辑、无意义重复文本、章节推动故事、结局呼应前文。纯算法检查（不调用模型、不强制限制），只给作者可操作的改进建议。

### 管理端查重与合并（需 `X-Admin-Key`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/duplicates` | `{totalBooks, publicBooks, groups:[同名分组], thin:[薄内容公开作品]}`；薄内容 = 公开且仅 1 章、不足 500 字 |
| POST | `/api/admin/novels/merge` | `{from, to}`；仅允许「同作者或同名」两本合并：把 `from` 章节追加到 `to`（按标题+字数去重）、迁移点赞/收藏/阅读/打赏/解锁、删除 `from`、写审计 `admin.merge_novels`；跨作者且不同名 → 400 |

---

## 5C. 第三轮：开放内容 API、OpenAPI、Feed 与监控（P4/P7/P9）

### 公开只读 API（无需登录，统一 JSON，有 ETag 与轻量限流）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/site` | 站点元信息、统一统计、语言、API/OpenAPI/Feed/Sitemap 入口 |
| GET | `/api/public/search?q=` | 统一搜索入口；与 `/api/public/books` 共用筛选/排序/分页（`q/genre/status/language/sort/page/limit/lang`） |
| GET | `/api/public/books` | 公开作品列表（分页、关键词、分类、语言、状态、`sort=updated\|new\|hot\|words\|reads`） |
| GET | `/api/public/books/{id}` | 单本元数据 + `related` 相关推荐 |
| GET | `/api/public/books/{id}/chapters` | 章节目录（含 `price/free/locked`） |
| GET | `/api/public/books/{id}/chapters/{n}` | 章节正文；未解锁付费章仅 `preview`，响应 `no-store` |
| GET | `/api/public/authors/{id}` | 作者信息与公开作品 |
| GET | `/api/public/genres` | 分类与公开作品数 |
| GET | `/api/public/stats` | 统一公开统计 |

- 只暴露 `Published && !TakenDown` 的作品；不返回草稿、用户隐私、密码哈希与任何密钥。
- 响应头含 `ETag`、`Cache-Control: public, max-age=120`；按 IP 限流（普通 300/min，已声明爬虫 1200/min），超限 `429` + `Retry-After`。
- `GET /openapi.json`：OpenAPI 3.1 机器可读文档（公开读接口 + 标注 Bearer 鉴权的写作接口；无任何管理员接口）。

### 订阅源（RSS / Atom / JSON Feed）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/feed.xml` | 全站最近更新公开作品（RSS 2.0，最多 50 条） |
| GET | `/atom.xml` | 同上（Atom 1.0） |
| GET | `/feed.json` | 同上（JSON Feed 1.1） |
| GET | `/author/{id}/feed.xml` | 单作者作品 RSS |
| GET | `/genres/{genre}/feed.xml` | 单分类作品 RSS |

### Sitemap 与 robots 分层

- `/sitemap.xml`（别名 `/sitemap-index.xml`）→ `/sitemap-{pages,books,chapters,authors,genres}.xml`；自动随数据更新，草稿/下架作品自动排除。
- 作品页/章节页的 hreflang 与 sitemap 条目只声明**真实有译文正文**的语言（`zh` + 有效译文），不再为无译文作品生成虚假英文页。
- `/robots.txt` 分开设置：`Googlebot / Bingbot / Baiduspider / YisouSpider / Bytespider / OAI-SearchBot / ChatGPT-User / PerplexityBot / Perplexity-User / Claude-SearchBot / Claude-User / Applebot` 允许抓取索引引用；
  `GPTBot / Google-Extended / CCBot / anthropic-ai / ClaudeBot / Applebot-Extended / meta-externalagent / Amazonbot / Diffbot` 等模型训练抓取按内容授权策略 `Disallow: /`。

### 监控（需 `X-Admin-Key`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/monitor` | `{stats, recent}`：`total / searchEngine / aiSearch / aiAgent / human / notFound / publicAPI / byLang / byPath / byStatus` 分开统计，`recent` 为最近 60 条访问（分类、UA、路径、状态码、语言、耗时） |

---

## 6. 偏好与模型

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET / PATCH | `/api/prefs` | 写作偏好：`tone, mode, pov, length, bookWords, autoDeai, autoRead, lang, readerBg, readerFs` |
| GET | `/api/stats` | 个人统计 |
| GET | `/api/models` | 我的模型（key 脱敏为 `abcd••••wxyz`） |
| POST | `/api/models` | 添加模型：`{name, base, model, key, test?}`；`test:true` 先真发一次请求，通了才存并置顶 |
| POST | `/api/models/{id}/use` | 设为当前使用 |
| DELETE | `/api/models/{id}` | 删除 |

模型厂商目录（18 家预设 base URL）在前端 `app/src/utils/engine.js` 的 `PROVIDERS`；
任何 OpenAI 兼容端点都可以（`base` 自动补 `/v1`，去掉尾部 `/chat/completions`）。

---

## 7. 站点页面（SSR，给爬虫与分享）

`/welcome`、`/library`、`/book/{id}`、`/free-ai-novel-writer`、`/terms`、`/privacy`、`/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/indexnow-key.txt`，以及两个验证文件。
全部支持 `?lang=zh|en|es|de|fr|ja|pt|ru`。详见 [`GEO-SEO.md`](./GEO-SEO.md)。

---

## 8. curl 最小闭环

```bash
B=https://story.highzo.top
TOKEN=$(curl -s $B/api/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"写手甲","account":"writer001","password":"pass1234"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

NOVEL=$(curl -s $B/api/ai/book -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"genre":"mystery","idea":"一座只在雨天出现的钟楼","chapters":2,"chapterWords":2000,"bookWords":20000}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["novel"]["id"])')

JOB=$(curl -s $B/api/write/start -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"novelId\":\"$NOVEL\",\"chapters\":1}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["job"]["id"])')

curl -s $B/api/write/job/$JOB -H "Authorization: Bearer $TOKEN"          # 按 checkAfter 轮询
curl -s "$B/api/novels/$NOVEL?full=1" -H "Authorization: Bearer $TOKEN"  # 看 bible / beats / 章节
```
