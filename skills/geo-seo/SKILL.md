---
name: geo-seo-multilingual
description: 为 aihumanstory（Go SSR）做出多语言 GEO/SEO：IP 解析国家自动选语言、hreflang、按语言拆分的 sitemap、llms.txt、robots.txt、IndexNow、百度/Google 验证文件。Use when the user asks about GEO, SEO, 多语言, hreflang, sitemap, llms.txt, 被 AI/搜索引擎搜到, indexing, or language auto-detection by IP.
---

# GEO / SEO · 多语言（aihumanstory 版）

适用对象：`story.highzo.top` 这套 Go 后端（SSR 页面 + uni-app H5 SPA）。
核心判断：**SPA 的 hash 路由源码只有 `<div id="app">`，爬虫读不到字**，所以所有可见内容都在 Go 端 SSR 输出；
客户端只负责 App 内的交互。完整原理与代码位置见 `../../docs/GEO-SEO.md`，语言实现见 `../../docs/LANGUAGES.md`。

## 已上线的东西（不要重复造）

| 能力 | 位置 | 说明 |
| --- | --- | --- |
| IP → 国家 → 语言 | `server/lang.go` + `server/geo.go` | `api.ip.sb/geoip` 主源，`ip-api.com`、`ipinfo.io` 兜底，内存缓存 24h；`/api/geo` 返回 `{ip,country,lang,source}` |
| 8 种语言 | `zh en es de fr ja pt ru` | 判定优先级：`?lang=` → cookie `lang` → IP → `Accept-Language` → `en` |
| 翻译目录 | `server/i18n_catalog.json` | key = 英文原文；`tc(lang, zh, en)` 查表，缺了回退英文；前端 `app/src/utils/i18n.more.js` |
| hreflang / canonical | `server/seo.go` `pageDoc` | 每页 8 个 `hreflang` + `x-default`(zh)；zh canonical 不带参，其余 `?lang=xx`；`og:locale` |
| SSR 页面 | `seo.go` / `seo_pages.go` / `welcome.go` / `legal.go` | `/library`、`/book/{id}`、`/free-ai-novel-writer`、`/welcome`、`/terms`、`/privacy` |
| sitemap.xml | `seo.go` `sitemapXML` | 每页 × 每语言一条 `<url>`，带全量 `xhtml:link`；书多时自动扩 |
| llms.txt | `seo.go` `llmsTXT` | 给 AI 爬虫的「人话说明书」：是什么、费用与权利、语言、页面、如何引用 |
| robots.txt | `seo.go` `robotsTXT` | 允许抓取；专门列出 GPTBot / OAI-SearchBot / ChatGPT-User / PerplexityBot / ClaudeBot 等 |
| IndexNow | `/indexnow-key.txt` | key `9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d`，改内容后推 Bing/Yandex |
| 站长验证 | `/baidu_verify_codeva-iUVBU9oRD0.html`、`/google391bc9455b781714.html` | 根目录可访问，200，内容与平台给定一致 |
| 真 404 | `main.go` 兜底 | 未匹配路径返回 404，不软 404 |

## 操作流程

1. **验证线上基础项**（任何改动后都跑一遍）：
   ```bash
   for p in /robots.txt /sitemap.xml /llms.txt /indexnow-key.txt \
            /baidu_verify_codeva-iUVBU9oRD0.html /google391bc9455b781714.html \
            /library /free-ai-novel-writer /welcome /terms /privacy; do
     printf "%-42s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' https://story.highzo.top$p)"
   done
   ```
   以及 `curl -s https://story.highzo.top/api/geo`、`curl -s "https://story.highzo.top/library?lang=ja" | grep -o '<html lang="[^"]*"'`。
2. **页面语言切换**：SSR 页面 `?lang=de` 强制德语；`/welcome` 宽屏介绍页右上有中/英切换，页脚有 8 语言链接；
   所有进 App 的链接必须带 `?app=1`（否则宽屏会被 `location.replace('/welcome')` 带走）。
3. **新增文案**：Go 里用 `tc(lang, 中文, English)` 写两份来源，再往 `i18n_catalog.json` 补其他 6 语译文（键=英文）；
   前端用 `L(zh, en)` + `i18n.more.js`。改完 `go build` 重新部署。
4. **新增页面**：SSR 输出用 `pageDoc` 的 `head()`（自动带 hreflang/canonical/og），加进 `sitemapXML` 与 `llmsTXT`；
   不要软 404；静态资源 `/assets/` 走一年 immutable 缓存。
5. **提交搜索引擎**：
   - Google：Search Console 已验证（验证文件已放根目录）→ 提交 `https://story.highzo.top/sitemap.xml`。
   - 百度：资源平台已验证（`baidu_verify_codeva-iUVBU9oRD0.html`）→ 提交 sitemap，可配主动推送。
   - Bing / Yandex：用 IndexNow（`/indexnow-key.txt`）在内容变更时推送 URL。
   - AI：`llms.txt` 已就位，robots 显式放行主流 AI 爬虫。
6. **新增语言**：`lang.go` 的 `LANGS` 加一行 + `countryLang` 加国家映射 + `i18n_catalog.json` 加一份 `<lang>` 译文 +
   前端 `i18n.js` 的 `LANGS` 与 `i18n.more.js`。sitemap / hreflang 会自动多出一整套。

## 容易踩的坑

- 改 nginx 前先查 `server_name` 冲突（同机还有其它站）；`proxy_read_timeout 900s` 不能删（写一章 2–5 分钟）。
- 英文 `canonical` 必带 `?lang=en`，否则与中文页重复收录；`x-default` 指中文。
- IP 判定在反向代理后面要读 `X-Real-IP` / `X-Forwarded-For`（nginx 已配），否则所有人的国家都是机房 IP。
- 未知路径不要 fallback 到首页（软 404 会被降权）。
- 内容审计：`curl -s "https://story.highzo.top/book/n_xxx?lang=de" | grep -c hreflang` 应为 9（8 语言 + x-default）。
- 修改验证文件时保持内容逐字一致（百度是 32 位 hex，Google 是 `google-site-verification: <文件名>`）。

## 给用户展示入口

需要链接时调 MCP `get_site_info { lang }`，会返回对应语言的 home / library / landing / welcome / terms / privacy 地址。
