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
| PATCH | `/api/novels/{id}` | 改元信息：`title/titleEn/blurb/blurbEn/genre/tags/cover/published/finished` → `{novel}` |
| DELETE | `/api/novels/{id}` | 删除 → `{ok:true}`，非本人 404 |
| POST | `/api/novels/{id}/chapters` | 新增章 `{title, body}` |
| PUT | `/api/novels/{id}/chapters/{idx}` | 保存某章（覆盖） |
| DELETE | `/api/novels/{id}/chapters/{idx}` | 删章 |
| POST | `/api/novels/{id}/like` | 切点赞（需登录，游客也可） |
| POST | `/api/novels/{id}/collect` | 切收藏 |
| POST | `/api/novels/{id}/read` | 记阅读进度 |
| POST | `/api/novels/{id}/comments` | 发评论 `{text}` |

`cover` 支持渐变代号 `#a|#b|首字` 或 `/covers/cv_xxx.jpg`。
`POST /api/upload/cover`（需正式账号，multipart）：上传封面，大小上限 **102400 字节**。

---

## 5. 偏好与模型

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

## 6. 站点页面（SSR，给爬虫与分享）

`/welcome`、`/library`、`/book/{id}`、`/free-ai-novel-writer`、`/terms`、`/privacy`、`/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/indexnow-key.txt`，以及两个验证文件。
全部支持 `?lang=zh|en|es|de|fr|ja|pt|ru`。详见 [`GEO-SEO.md`](./GEO-SEO.md)。

---

## 7. curl 最小闭环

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
