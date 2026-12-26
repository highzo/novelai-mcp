# GEO / SEO 怎么做（aihumanstory 实战版）

> 目标：让 **传统搜索引擎**（Google / 百度 / Bing）和 **AI 搜索**（ChatGPT / Perplexity / Claude / Gemini / 豆包等）都能
> 抓得到、读得懂、愿意引用 **story.highzo.top**；同时覆盖 8 种语言的用户。
>
> 配套：语言实现细节见 [`LANGUAGES.md`](./LANGUAGES.md)，可执行清单见 [`../skills/geo-seo/SKILL.md`](../skills/geo-seo/SKILL.md)。

---

## 0. 一句话原理

**GEO（Generative Engine Optimization）= 让 AI 能拿到干净、可引用、结构化的内容；SEO = 让爬虫能收录、能分流、不重复、不软 404。**
我们的站点是 uni-app 的 hash 路由 SPA，`curl` 首页只会看到 `<div id="app"></div>` —— 所以：

> **所有给爬虫看的内容，全部由 Go 后端 SSR 输出；SPA 只服务 App 内交互。**

具体做法：给 6 个「机器可读页面」+ 书城每一本书 `/book/{id}` 生成真 HTML，再用 `hreflang` / `sitemap` / `llms.txt` /
`robots.txt` / `JSON-LD` 把多语言关系与实体信息说清楚。

---

## 1. 站点结构（SSR 真页面）

| 路径 | 作用 | 例子 |
| --- | --- | --- |
| `/` | App 入口（SPA）；宽屏访问会被导向 `/welcome` | `/?app=1&lang=de` 强制进 App |
| `/welcome` | 宽屏介绍页（GEO 主阵地，含功能卡片、步骤、FAQ） | `/welcome?lang=ja` |
| `/library` | 书城列表（服务端渲染，全量书目 + 链接） | `/library?lang=fr` |
| `/book/{id}` | 单书详情页：前 3 章全文 + `Book` JSON-LD | `/book/n_xxx?lang=de` |
| `/free-ai-novel-writer` | 落地页（怎么用、FAQ、对比） | `/free-ai-novel-writer?lang=de` |
| `/terms`、`/privacy` | 法务页（E-E-A-T 信任信号） | `/terms?lang=en` |
| `/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/indexnow-key.txt` | 爬虫与 AI 的入口文件 | — |
| 未知路径 | **真 404**（不 fallback 首页，避免软 404 降权） | `/no-such-page` → 404 |

实现位置：`server/seo.go`、`server/seo_pages.go`、`server/welcome.go`、`server/legal.go`；路由在 `server/main.go`。

> 进 App 的链接**一律带 `?app=1`**（如 `/?app=1&lang=es`）。宽屏脚本只在 `innerWidth >= 1024 && !?app=1` 时 `location.replace('/welcome')`，
> 所以分享链接给桌面用户时请直接给 `/welcome` 或带 `?app=1` 的链接，避免被导走。

---

## 2. 多语言：按 IP 判国家 + `?lang=` 兜底

- **支持语言（8）**：`zh` 简体中文、`en` English、`es` Español、`de` Deutsch、`fr` Français、`ja` 日本語、`pt` Português、`ru` Русский。
- **判定优先级**：`?lang=xx` → cookie `lang` → **IP 国家**（`api.ip.sb/geoip`，`ip-api.com` / `ipinfo.io` 兜底，内存缓存 24h）→ `Accept-Language` 首个支持语言 → **`en`**。
- **国家 → 语言**：`CN/HK/MO/TW/SG/MY → zh`；`DE/AT/CH/LI → de`；`FR/BE/LU/MC/… → fr`；`JP → ja`；`ES/MX/AR/… → es`；`PT/BR/… → pt`；`RU/BY/KZ/KG → ru`；其余默认 **en**。
- **调试接口**：`GET /api/geo` → `{"ip":"…","country":"DE","lang":"de","source":"ip:DE"}`；`source` ∈ `query | cookie | ip:XX | accept-language | default`。
- **反代要求**：站点在 nginx 后面，取 IP 必须读 `X-Real-IP` / `X-Forwarded-For`，否则全部显示机房 IP、所有访客都变成同一种语言。

> 为什么默认是 `en` 而不是 `zh`：`api.ip.sb` 查不到或未登记的国家/地区，英文是互联网通用语；中文区的 `CN/HK/MO/TW/SG/MY` 都明确映射到 `zh`。
> 任何用户都能用 `?lang=zh` 覆盖。

### 每个页面的 hreflang 规则（别写错）

以 `/library` 为例，SSR 输出 9 条：

```html
<link rel="alternate" hreflang="zh-CN" href="https://story.highzo.top/library">
<link rel="alternate" hreflang="en"    href="https://story.highzo.top/library?lang=en">
<link rel="alternate" hreflang="es"    href="https://story.highzo.top/library?lang=es">
<link rel="alternate" hreflang="de"    href="https://story.highzo.top/library?lang=de">
<link rel="alternate" hreflang="fr"    href="https://story.highzo.top/library?lang=fr">
<link rel="alternate" hreflang="ja"    href="https://story.highzo.top/library?lang=ja">
<link rel="alternate" hreflang="pt"    href="https://story.highzo.top/library?lang=pt">
<link rel="alternate" hreflang="ru"    href="https://story.highzo.top/library?lang=ru">
<link rel="alternate" hreflang="x-default" href="https://story.highzo.top/library">
```

- **中文 canonical 不带参数**；其他语言 canonical 必带 `?lang=xx`（否则会被当作与中文重复、只收录一份）。
- `x-default` 指向中文版（`LANGS` 的第一项）。
- `<html lang="zh-CN" dir="ltr">`、`<meta property="og:locale" content="de_DE">` 随语言变化。
- 首页 JSON-LD 的 `inLanguage` 列出全部 8 种语言。

---

## 3. sitemap.xml：按语言拆条，不混写

- 每个页面 **每种语言一条 `<url>`**，每条 `<url>` 都带**全量 8 语言 + x-default** 的 `xhtml:link`。
- 规模 = 页面数（书城、落地页、欢迎页、法务页、每本书…）× 8。实测上线时 32 页 → **256 条 `<url>`**，书会随书城增长自动扩。
- `<lastmod>` 用内容更新时间（书籍用 `updatedAt`），别用构建时间，避免无意义重抓。
- 示例（节选）：

```xml
<url>
  <loc>https://story.highzo.top/library?lang=de</loc>
  <lastmod>2026-12-19</lastmod>
  <xhtml:link rel="alternate" hreflang="zh-CN" href="https://story.highzo.top/library"/>
  <xhtml:link rel="alternate" hreflang="de" href="https://story.highzo.top/library?lang=de"/>
  <!-- …其余语言 + x-default -->
</url>
```

- 自检：`curl -s https://story.highzo.top/sitemap.xml | grep -c '<loc>'` → `256`（随书数变化）；`grep -c 'xhtml:link'` 应 ≈ `<loc>` 数 × 9。

---

## 4. llms.txt：写给 AI 看的说明书

`llms.txt` 是给大模型爬虫的简化文档（类似「站点摘要 + 引用规范」），内容分行文、中文两版：

1. **标题 + 一句话**：免费 AI 写小说、免费阅读、不签约、不买断、不收阅读费。
2. **是什么**：长篇不是样章（一本 ≥2 万字、一章 ≥2000 字）、先排大纲后逐章写、去 AI 味 A–G 七关、可自带模型。
3. **费用与权利**：免费写（平台免费模型池，不用 Key）；免费读；不签约、不独家；著作权归作者。
4. **语言**：列出 8 种语言 + 按 IP 自动选 + `?lang=xx` 强制；给各语言入口。
5. **主要页面**：首页、书城（书目数量）、落地页、以及每本书的标题/作者/章数/字数链接。
6. **How to cite**：告诉 AI 引用时怎么写（站点名 + URL）。

抓取：`curl -s https://story.highzo.top/llms.txt`。改页面/新书时它自动更新（动态生成，不是静态文件）。

---

## 5. robots.txt：搜索抓取与模型训练分开授权

```
User-agent: *
Allow: /
Allow: /api/public/
Disallow: /api/

# --- Search discovery & AI-answer retrieval (allowed) ---
User-agent: Googlebot
Allow: /
Allow: /api/public/
Disallow: /api/
User-agent: OAI-SearchBot
Allow: / /api/public/   # 用于 ChatGPT 搜索发现
User-agent: ChatGPT-User
Allow: / /api/public/   # 用户发起的网页访问
User-agent: PerplexityBot / Claude-SearchBot / Claude-User / Bingbot / Baiduspider ...
Allow: /

# --- Model-training crawlers (opt-out by content policy) ---
User-agent: GPTBot
Disallow: /
User-agent: Google-Extended
Disallow: /
User-agent: CCBot
Disallow: /
User-agent: anthropic-ai
Disallow: /
User-agent: ClaudeBot
Disallow: /
# … Applebot-Extended / meta-externalagent / Amazonbot / Diffbot

Sitemap: https://story.highzo.top/sitemap.xml
Sitemap: https://story.highzo.top/sitemap-index.xml
```

要点：
- **搜索发现与模型训练是两套权限**：`OAI-SearchBot`（ChatGPT 搜索）、`ChatGPT-User`（用户触发访问）与 `GPTBot`（训练抓取）是不同 UA，必须分开设置；本项目允许前者、按内容授权策略默认拒绝后者。
- `/api/` 不让爬（私有接口），但 **`/api/public/` 明确放行**，给 AI/聚合器读结构化数据；
- 只放行 `llms.txt` 还不够，内容页本身也要能被抓；
- 单列 `/openapi.json`、`/feed.xml`、`/atom.xml`、`/feed.json` 与 `/api/public/site`，让 AI 与开发者能发现机器接口；
- **作品页的 hreflang / sitemap 条目只声明真实有译文正文的语言**（原著 zh + 有效译文）；没有译文就不生成英文页/英文条，避免把中文正文伪装成英文翻译页。
- 首页/图书馆/搜索 API 共用同一公开口径 `Published && !TakenDown`，不出现「图书馆 27 本、API 20 本」这种不一致。

---

## 6. 结构化数据（JSON-LD）

- **首页**：`WebSite` + `SearchAction`（站内搜索入口）+ `inLanguage: [8 种语言]`。
- **落地页 `/free-ai-novel-writer`**：`FAQPage`（取正文 FAQ 前 4 条，问题与答案来自同一份数据，保证页面可见文本与 JSON-LD 一致——不一致会被判作弊）。
- **书籍页 `/book/{id}`**：`Book`（`name`、`author`、`inLanguage`、`bookEdition`、`numberOfPages` 可省略、`description`、`url`），前 3 章正文直接 SSR 输出，方便 AI 直接引用原文片段。
- 原则：**JSON-LD 里的事实必须和页面可见文字一致**；别放页面里看不到的评价/评分。

---

## 7. 站长验证文件（已上线）

| 平台 | URL | 内容 |
| --- | --- | --- |
| 百度搜索资源平台 | `https://story.highzo.top/baidu_verify_codeva-iUVBU9oRD0.html` | `f349789fc0329520867d1989ce61ad03` |
| Google Search Console | `https://story.highzo.top/google391bc9455b781714.html` | `google-site-verification: google391bc9455b781714.html` |

- 两个文件同时在 **Go 路由**（`server/main.go` 精确返回 200 `text/html`）和 **nginx 静态目录 `/opt/novelai/web/`** 放了副本，双保险。
- 验证通过后在两个平台分别提交 `sitemap.xml`；百度可再用主动推送 / API 提交新书 URL。

---

## 8. IndexNow（Bing / Yandex 主动推送）

- Key 文件：`https://story.highzo.top/indexnow-key.txt` → `9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d`。
- 新书发布 / 章节更新 / 关键页面改动后推送：

```bash
curl -s "https://api.indexnow.org/indexnow?url=https://story.highzo.top/book/n_xxx&key=9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d"
```

批量推送（POST JSON）：

```bash
curl -s https://api.indexnow.org/indexnow -H 'Content-Type: application/json' -d '{
  "host": "story.highzo.top",
  "key": "9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d",
  "keyLocation": "https://story.highzo.top/indexnow-key.txt",
  "urlList": [
    "https://story.highzo.top/book/n_xxx",
    "https://story.highzo.top/book/n_xxx?lang=en",
    "https://story.highzo.top/library?lang=de"
  ]
}'
```

- 同一 URL 别一天推很多次；Google 不吃 IndexNow（用 Search Console 或 sitemap）。

---

## 9. 缓存与性能（被收录的隐形前提）

- `/assets/*`（Vite 带 hash 的静态文件）：`Cache-Control: public, max-age=31536000, immutable`。
- SSR HTML：短缓存 / 协商缓存，保证新书能快速被抓到。
- 首屏体积小：App 是 SPA 分开的，SSR 页面无 JS 依赖也能读全文（对 AI 爬虫尤其重要）。
- 写一章要 2–5 分钟，nginx `proxy_read_timeout 900s` **不能删**（与 SEO 无关，但部署时容易踩）。

---

## 10. 验收清单（每次上线后跑）

```bash
BASE=https://story.highzo.top
# 1) 状态码
for p in / /welcome /library /free-ai-novel-writer /terms /privacy /robots.txt /sitemap.xml /llms.txt \
         /indexnow-key.txt /baidu_verify_codeva-iUVBU9oRD0.html /google391bc9455b781714.html; do
  printf "%-44s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' $BASE$p)"
done
# 2) 真 404
curl -s -o /dev/null -w '404 check: %{http_code}\n' $BASE/definitely-not-here
# 3) 多语言 SSR + hreflang
curl -s "$BASE/free-ai-novel-writer?lang=de" | grep -o '<h1[^>]*>[^<]*' | head -1
curl -s "$BASE/library?lang=ja" | grep -c 'rel="alternate"'
curl -s "$BASE/terms?lang=de" | grep -o '<html lang="[^"]*"'
# 4) sitemap 条数与多语言
curl -s $BASE/sitemap.xml | grep -c '<loc>'
curl -s $BASE/sitemap.xml | grep -c 'xhtml:link'
# 5) llms / robots
curl -s $BASE/llms.txt | grep -E 'Languages|How to cite' | head -3
curl -s $BASE/robots.txt | grep -c '^User-agent:'
# 6) IP 判语言（Geo）
curl -s $BASE/api/geo
```

**期望**：全部 200；未知路径 404；德语页 `<h1>` 是德语；`alternate` 为 9；`<loc>` = 页数×8；robots 15 段 `User-agent`；`/api/geo` 返回你的国家与 `source: ip:XX`。

预发布环境可用 `X-Real-IP` 伪造国家验证：

```bash
curl -s -H 'X-Real-IP: 84.128.255.1' http://127.0.0.1:8311/api/geo   # → country DE, lang de
```

---

## 11. 常见坑

| 坑 | 后果 | 正确做法 |
| --- | --- | --- |
| SPA 首页给爬虫空壳 | 搜不到、AI 抓不到正文 | 所有索引页走 Go SSR |
| 英文页 canonical 不带 `?lang=` | 8 份内容被判重复 | 非中文都带 `?lang=xx`，zh 不带 |
| 未知路径返回首页 200 | 软 404 降权、垃圾页被收录 | 真 404 |
| hreflang 只写单向（A→B） | 搜索引擎忽略回链 | 每页输出全量 8 语言 + x-default |
| sitemap 只写中文 URL | 其他语言收录慢 | 每页每语言一条 `<url>` |
| `llms.txt` 与页面文案不一致 | 引用错、可信度降 | 同源数据生成，FAQ 与 JSON-LD 共用一份 |
| 反代没传 `X-Real-IP` | 所有人同语言 | nginx 配 `proxy_set_header X-Real-IP $remote_addr;` |
| 验证文件放 SPA 路由里 | 平台验证失败 | 根路径直接 200 返回纯文本内容 |
| 多站点同机改 nginx | 串站 | 改前查 `server_name` 冲突 |
| robots 拦了爬虫资源 `/assets/` | 渲染异常 | 只拦 `/api/`，`/assets/` 放行 |
