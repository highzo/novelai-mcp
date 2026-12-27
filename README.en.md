# aihumanstory · AI Novel-Writing Skill + MCP

An **Agent Skill** for long-form Chinese fiction, a **de-AI-style engine** (scores 0–99 and actually rewrites), a **zero-dependency MCP server**, and a reusable **multilingual GEO/SEO** playbook.
Live site: **https://story.highzo.top** — free to write, free to read, no contract, no paywall.

[中文](./README.md) · [日本語](./docs/i18n/ja.md) · [Deutsch](./docs/i18n/de.md) · [Français](./docs/i18n/fr.md) · [Español](./docs/i18n/es.md) · [Português](./docs/i18n/pt.md) · [Русский](./docs/i18n/ru.md)

---

## What's inside

| Path | What it is |
| --- | --- |
| [`SKILL.md`](./SKILL.md) | Main Agent Skill (frontmatter + workflows for writing, de-AI-style, multilingual). Written in Chinese; agents and readers can follow the tool names and rules as-is |
| [`skills/geo-seo/SKILL.md`](./skills/geo-seo/SKILL.md) | GEO/SEO sub-skill: hreflang, sitemap, llms.txt, IndexNow, search-console verification |
| [`mcp/server.mjs`](./mcp/server.mjs) | MCP server: Node ≥ 18, **zero dependencies**, stdio + optional HTTP bridge, 31 tools |
| [`references/`](./references) | Long-form methodology: chapter skeleton, expansion, hooks, dialogue, characters, plot structure (MIT-sourced, see `SOURCES.md`) |
| [`docs/GEO-SEO.en.md`](./docs/GEO-SEO.en.md) | Full GEO/SEO playbook (English) |
| [`docs/LANGUAGES.md`](./docs/LANGUAGES.md) | How the 8-language system works, and how to add a language |
| [`docs/API.md`](./docs/API.md) | HTTP API reference behind the MCP tools |
| [`examples/`](./examples) | Ready-to-paste MCP configs for Claude Desktop, Cursor, VS Code, OpenClaw |

---

## Quick start (MCP)

Requires **Node.js ≥ 18**. No `npm install` — nothing to build.

```jsonc
// Claude Desktop: ~/Library/Application Support/Claude/claude_desktop_config.json (macOS)
//                 %APPDATA%\Claude\claude_desktop_config.json (Windows)
{
  "mcpServers": {
    "aihumanstory": {
      "command": "node",
      "args": ["/absolute/path/to/skill-publish/mcp/server.mjs"],
      "env": { "AIHUMANSTORY_BASE": "https://story.highzo.top" }
    }
  }
}
```

Then just ask your agent:

> "Start a mystery novel: a clock tower that only appears on rainy days. Show me the outline first."
> "Write the first two chapters from that outline." "Check the progress." "Run a de-AI-style pass on chapter 1; rewrite if the score is below 85."

Self-check (read-only): `node mcp/server.mjs --selftest`.
Optional HTTP bridge: `node mcp/server.mjs --http 3030` → `POST http://127.0.0.1:3030/mcp`.

### Account & token

- **Reading, searching, de-AI-style checks** need no account.
- **Writing** (outline / serial writing / editing) needs a regular writer account. Ask the agent to call `auth_login` or `auth_register`; the token is stored in `~/.aihumanstory-mcp-token.json` (mode 0600).
- Or pass `AIHUMANSTORY_TOKEN` via env (takes precedence). Password hashes are never returned by the API.

---

## The 31 MCP tools

| Tool | Purpose | Login |
| --- | --- | --- |
| `get_site_info` | Multilingual entry links, supported languages, public pages, API list | no |
| `search_books` | Search the library (`q / genre / status / sort / lang / limit`) | no |
| `get_book` | Book detail + chapter list; `full:true` adds `bible` and `beats` | no (full: owner only) |
| `read_chapter` | Read one chapter's full text | no |
| `scan_ai_flavor` | De-AI-style scan: 0–99 score, verdict, hits per gate | no |
| `fix_ai_flavor` | Rewrite to remove AI flavor: new text, before/after score, change log | no |
| `get_writing_method` | Read methodology: `longform / expand / hook / dialogue / character / outline` | no |
| `auth_register` | Create a writer account and persist token | — |
| `auth_login` | Log in and persist token | — |
| `whoami` | Current account, `canWrite` | — |
| `my_books` | Books authored by the account | yes |
| `plan_book` | Outline only: characters, unbreakable rule, beats, synopsis | yes |
| `start_write` | Order N chapters; returns job code, ETA and polling hint immediately | yes |
| `write_status` | Job progress (`percent/step/chapterNow/remainingSec/state`) | yes |
| `stop_write` | Stop a job; finished chapters are kept | yes |
| `update_book` | Edit title/English title/blurb/genre/tags/cover/published/finished | yes |
| `list_genres` | Genres with public book counts (public read) | no |
| `list_authors` | Public authors with followers and book counts (public read) | no |
| `get_rankings` | Rankings: `hot / reads / words / new / updated` (public read) | no |
| `get_latest_books` | Recently updated public books (public read) | no |
| `create_chapter` | Add a chapter to your own book; idempotent on identical title+body | yes |
| `translate_book` | Translate into `en/ja/es/de/fr/pt/ru`; translations are stored separately | yes |
| `publish_book` | Publish / unpublish your own book (idempotent; no admin powers) | yes |
| `get_collections` | Five bookstore collections with live counts (open / classics / original / short / jokes) | no |
| `list_stories` | Browse classic & short stories (`collection / type / country / age / q / mode=compact`) | no |
| `get_story` | Full story text, paragraphs, moral, origin, license, reading duration | no |
| `random_story` | Random story for bots to tell (`type / collection / durationMax / exclude`) | no |
| `list_jokes` | Browse jokes (`type / q / age / mode=compact`) | no |
| `random_joke` | Random joke for bots to tell (`type / exclude`) | no |
| `search_web` | Web search (real fetch + AI summary of real sources, attribution & license, no full-text copying) | no |
| `knowledge_query` | Cross-collection knowledge query across novels / stories / jokes, optional sources | no |

Details and response samples: [`mcp/README.md`](./mcp/README.md) · raw endpoints: [`docs/API.md`](./docs/API.md).

---

## How long-form writing works

1. **Outline** (`/api/ai/book`): character files (want / fear / secret / habit), **one unbreakable rule of the world**, and N chapter beats (goal / cost / hook). No prose yet.
2. **Order** (`/api/write/start`): returns a job code `J-XXXXXX` and `remainingSec` immediately; writing runs in the background.
3. **One chapter = 5 beats → 3 segments (44% / 34% / 22%, +18% buffer) → de-AI-style → word-count top-up**. Never one call for a whole chapter.
4. **Consistency**: `bible` + rolling ≤200-char chapter recaps + last 700 chars of the previous chapter. The full text is never fed back to the model.
5. **De-AI-style**: 7 gates (A–G), 0–99 score, real rewriting. Typical AI prose scores ~45; after fixing, 90+.
6. **Hard floors**: ≥ 2,000 Chinese characters per chapter, ≥ 20,000 per book.

---

## Multilingual & GEO/SEO

8 languages: `zh` 简体中文 · `en` English · `es` Español · `de` Deutsch · `fr` Français · `ja` 日本語 · `pt` Português · `ru` Русский.

- **Language by IP country** via `api.ip.sb/geoip` (fallbacks: `ip-api.com`, `ipinfo.io`; 24h cache). Priority: `?lang=` → cookie `lang` → IP → `Accept-Language` → `en`.
- `GET /api/geo` → `{"ip":"…","country":"DE","lang":"de","source":"ip:DE"}`.
- Every SSR page ships 8 `hreflang` links + `x-default`, per-language `canonical`, `og:locale`, `<html lang dir>`.
- `sitemap.xml` lists every page × every language with full `xhtml:link` sets.
- `llms.txt` speaks to AI crawlers; `robots.txt` explicitly allows GPTBot / OAI-SearchBot / ChatGPT-User / PerplexityBot / ClaudeBot and friends.
- Verification files live at the site root: `/baidu_verify_codeva-iUVBU9oRD0.html`, `/google391bc9455b781714.html`; IndexNow key at `/indexnow-key.txt`.

Full playbook: [`docs/GEO-SEO.en.md`](./docs/GEO-SEO.en.md) · language internals: [`docs/LANGUAGES.md`](./docs/LANGUAGES.md).

---

## Coins, paid chapters & moderation (phase 4)

No real payment gateway — only an in-site coin economy. Full endpoints: [`docs/API.md`](./docs/API.md) §5.

- **Coins**: 100 welcome bonus on first wallet access; +10 per daily check-in; one-time redeem codes `NVL-XXXX-XXXX` issued from the admin console.
- **Paid chapters**: authors price a chapter 0–999 coins (0 = free). Readers unlock a chapter once (permanent) or subscribe to VIP (30 coins / 30 days) for every paid chapter. Authors keep **70%** of unlocks and **90%** of tips (1–5000); VIP fees go to the platform.
- **Licenses**: per-book `arr` / `cc-by-nc` / `cc-by` / `cc0`, surfaced on book pages, the public API, SSR and the `License:` line of `/llms-full.txt`.
- **Paywall**: locked chapters only ever expose a short `preview` — in `/api/novels/{id}`, `/api/novels/{id}/chapters/{idx}`, the public API, SSR book/chapter pages, and JSON-LD (`isAccessibleForFree:false`).
- **Moderation**: report a book / chapter / comment / author; the admin console (header `X-Admin-Key`, key in server `data/admin.key`) shows overview stats, resolves reports (dismiss / warn / takedown / restore / delete comment / delete book / ban author), bans users (their public books are taken down automatically), generates redeem codes, and keeps an audit log.

---

## Use it without MCP

```bash
TOKEN=$(curl -s https://story.highzo.top/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"writer","account":"writer001","password":"your-password"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

curl -s https://story.highzo.top/api/ai/book -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"genre":"mystery","idea":"a clock tower that appears on rainy days","chapters":2,"chapterWords":2000,"bookWords":20000}'

curl -s https://story.highzo.top/api/write/start -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"novelId":"n_xxxx","chapters":1}'

curl -s https://story.highzo.top/api/deai/fix -H 'Content-Type: application/json' \
  -d '{"text":"…"}'
```

---

## License

- Code and docs: **MIT** ([`LICENSE`](./LICENSE)).
- `references/` distills [PenglongHuang/chinese-novelist-skill](https://github.com/PenglongHuang/chinese-novelist-skill) (MIT) — see [`references/SOURCES.md`](./references/SOURCES.md).
