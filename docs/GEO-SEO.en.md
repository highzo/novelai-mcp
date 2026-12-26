# GEO / SEO Playbook (aihumanstory, production-tested)

> Goal: make **story.highzo.top** crawlable, understandable and citable by classic search engines (Google, Baidu, Bing)
> **and** by AI search (ChatGPT, Perplexity, Claude, Gemini, …) — in 8 languages.
> Language internals: [`LANGUAGES.md`](./LANGUAGES.md) · executable checklist: [`../skills/geo-seo/SKILL.md`](../skills/geo-seo/SKILL.md).

---

## 0. The one-line principle

**GEO = give generative engines clean, structured, quotable content. SEO = let crawlers index, route and disambiguate it.**

The app is a hash-routed uni-app SPA — `curl /` only returns `<div id="app"></div>`. Therefore:

> **Everything a crawler needs is rendered server-side by the Go backend. The SPA only serves in-app interaction.**

---

## 1. Server-rendered pages

| Path | Purpose | Example |
| --- | --- | --- |
| `/` | App entry (SPA); wide screens are redirected to `/welcome` | `/?app=1&lang=de` forces the app |
| `/welcome` | Desktop intro page (cards, steps, FAQ) | `/welcome?lang=ja` |
| `/library` | Library listing, fully SSR | `/library?lang=fr` |
| `/book/{id}` | Book page: first 3 chapters in full + `Book` JSON-LD | `/book/n_xxx?lang=de` |
| `/free-ai-novel-writer` | Landing page (how it works, FAQ) | `/free-ai-novel-writer?lang=de` |
| `/terms`, `/privacy` | Legal pages (E-E-A-T trust) | `/terms?lang=en` |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/indexnow-key.txt` | Crawler / AI entry points | — |
| Anything else | **Real 404** (never soft-fallback to the home page) | `/no-such-page` → 404 |

Code: `server/seo.go`, `server/seo_pages.go`, `server/welcome.go`, `server/legal.go`; routes in `server/main.go`.

> Always link into the app with `?app=1` (e.g. `/?app=1&lang=es`). The redirect script only fires on `innerWidth >= 1024 && !?app=1`.

---

## 2. Multilingual routing

- **Languages (8)**: `zh`, `en`, `es`, `de`, `fr`, `ja`, `pt`, `ru`.
- **Resolution order**: `?lang=xx` → cookie `lang` → **IP country** (`api.ip.sb/geoip`; fallback `ip-api.com`, `ipinfo.io`; cached 24h) → first supported `Accept-Language` → **`en`**.
- **Country → language**: `CN/HK/MO/TW/SG/MY→zh`, `DE/AT/CH/LI→de`, `FR/BE/LU/MC/…→fr`, `JP→ja`, `ES/MX/AR/…→es`, `PT/BR/…→pt`, `RU/BY/KZ/KG→ru`, everything else → **`en`**.
- **Debug**: `GET /api/geo` → `{"ip":"…","country":"DE","lang":"de","source":"ip:DE"}`; `source ∈ query | cookie | ip:XX | accept-language | default`.
- **Behind a proxy**: read `X-Real-IP` / `X-Forwarded-For`, or every visitor resolves to the datacenter IP.

### hreflang on every page (9 links)

```html
<link rel="alternate" hreflang="zh-CN" href="https://story.highzo.top/library">
<link rel="alternate" hreflang="en" href="https://story.highzo.top/library?lang=en">
<!-- … es de fr ja pt ru … -->
<link rel="alternate" hreflang="x-default" href="https://story.highzo.top/library">
```

- Chinese `canonical` has **no** query; every other language **must** carry `?lang=xx`.
- `x-default` = Chinese; `<html lang>` and `og:locale` change per language; home JSON-LD lists all 8 in `inLanguage`.

---

## 3. sitemap.xml — one `<url>` per page per language

Each `<url>` carries the full set of 8 `xhtml:link` alternates + `x-default`. At launch: 32 pages × 8 = **256 `<loc>`** entries, growing automatically with the library. `<lastmod>` uses content timestamps (book `updatedAt`), never build time.

```bash
curl -s https://story.highzo.top/sitemap.xml | grep -c '<loc>'       # 256+
curl -s https://story.highzo.top/sitemap.xml | grep -c 'xhtml:link'  # ≈ loc × 9
```

---

## 4. llms.txt — the site manual for AI crawlers

Generated dynamically (not a static file), bilingual (EN/ZH):

1. Title + one-liner (free AI novel writer, free reading, no contract, no paywall).
2. What it is: real long-form (≥20,000 Chinese chars per book, ≥2,000 per chapter), outline-first, 7-gate de-AI-style pass, bring-your-own-model.
3. Cost & rights: free to write (platform model pool), free to read, no exclusivity, copyright stays with the author.
4. Languages: all 8 + IP detection + `?lang=xx`, with localized entry links.
5. Main pages: home, library (with book count), landing, and every book with title/author/chapters/word count.
6. How to cite.

---

## 5. robots.txt — explicitly welcome AI bots

15 named `User-agent` blocks: `*`, `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Claude-SearchBot`, `Google-Extended`, `Applebot-Extended`, `Bytespider`, `Baiduspider`, `Bingbot`, `YandexBot`, … All `Allow: /`, `Disallow: /api/`, plus `Sitemap:`. Listing AI crawlers by name matters: some only honour an exact match.

---

## 6. Structured data (JSON-LD)

- Home: `WebSite` + `SearchAction`, `inLanguage` = all 8 languages.
- Landing page: `FAQPage` from the *same* data that renders the visible FAQ (visible text must equal markup).
- Book page: `Book` (`name`, `author`, `description`, `url`, `inLanguage`); first 3 chapters are in the HTML so generative engines can quote the actual prose.

---

## 7. Search-console verification files (live)

| Platform | URL | Body |
| --- | --- | --- |
| Baidu | `/baidu_verify_codeva-iUVBU9oRD0.html` | `f349789fc0329520867d1989ce61ad03` |
| Google | `/google391bc9455b781714.html` | `google-site-verification: google391bc9455b781714.html` |

Served with HTTP 200 both by a Go route and as static files under the nginx web root. After verification, submit `/sitemap.xml` in both consoles.

---

## 8. IndexNow (Bing / Yandex)

Key file: `https://story.highzo.top/indexnow-key.txt` (`9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d`).

```bash
curl -s https://api.indexnow.org/indexnow -H 'Content-Type: application/json' -d '{
  "host": "story.highzo.top",
  "key": "9f3c1d7b2a4e6f8c0b5d3a1e7c9f2b4d",
  "keyLocation": "https://story.highzo.top/indexnow-key.txt",
  "urlList": ["https://story.highzo.top/book/n_xxx", "https://story.highzo.top/library?lang=de"]
}'
```

Google does not use IndexNow — use Search Console / sitemap there.

---

## 9. Performance & caching

`/assets/*` (hashed Vite output) → `Cache-Control: public, max-age=31536000, immutable`. SSR HTML is readable without JavaScript, which is what AI crawlers prefer. Keep nginx `proxy_read_timeout 900s`: writing one chapter takes 2–5 minutes.

---

## 10. Acceptance checklist

**Expected**: every URL 200; unknown path 404; German `<h1>` is German; 9 `alternate` links per page; `<loc>` = pages × 8; 15 `User-agent` blocks in robots; `/api/geo` returns your country with `source: ip:XX`.

```bash
BASE=https://story.highzo.top
for p in / /welcome /library /free-ai-novel-writer /terms /privacy /robots.txt /sitemap.xml /llms.txt \
         /indexnow-key.txt /baidu_verify_codeva-iUVBU9oRD0.html /google391bc9455b781714.html; do
  printf "%-44s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' $BASE$p)"
done
curl -s -o /dev/null -w '404 check: %{http_code}\n' $BASE/definitely-not-here
curl -s "$BASE/free-ai-novel-writer?lang=de" | grep -o '<h1[^>]*>[^<]*' | head -1
curl -s "$BASE/library?lang=ja" | grep -c 'rel="alternate"'
curl -s $BASE/sitemap.xml | grep -c '<loc>'
curl -s $BASE/llms.txt | grep -E 'Languages|How to cite' | head -3
curl -s $BASE/robots.txt | grep -c '^User-agent:'
curl -s $BASE/api/geo
```

Staging trick — fake a country with a header:

```bash
curl -s -H 'X-Real-IP: 84.128.255.1' http://127.0.0.1:8311/api/geo   # country DE, lang de
```

---

## 11. Common pitfalls

| Pitfall | Consequence | Fix |
| --- | --- | --- |
| SPA shell served to crawlers | Nothing indexed, nothing to quote | SSR every indexable page |
| English canonical without `?lang=` | 8 duplicates | zh has no param, others carry it |
| Soft 404 (home page with 200) | Junk pages indexed, ranking loss | Real 404 |
| One-way hreflang | Ignored | Full set on every page |
| Sitemap lists only the Chinese URLs | Other languages slow to index | One `<url>` per language |
| llms.txt drifts from page copy | Wrong citations | Generate from the same source |
| Proxy drops `X-Real-IP` | Everyone gets one language | Set `X-Real-IP` in nginx |
| Verification files behind SPA routing | Verification fails | Plain 200 at root |
| nginx change on a shared host | Other sites break | Check `server_name` conflicts first |
| robots blocks `/assets/` | Rendering breaks | Only block `/api/` |
