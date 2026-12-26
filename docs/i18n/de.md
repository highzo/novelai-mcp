# aihumanstory · KI-Roman-Skill + MCP

Ein **Agent-Skill** und **MCP-Server** für das Schreiben langer chinesischer Romane auf **story.highzo.top**.
Kostenlos schreiben, kostenlos lesen – kein Vertrag, keine Exklusivität, keine Paywall.

[中文 README](../README.md) · [English README](../README.en.md)

## Funktionen

- **Kein Roman in einem Rutsch**: Zuerst entsteht ein Outline (Figuren, eine unveränderliche Regel der Welt, Kapitel-Beats),
  dann wird im Hintergrund Kapitel für Kapitel geschrieben – mindestens 2.000 chinesische Zeichen pro Kapitel, 20.000 pro Buch.
- **De-AI-Stil (去 AI 味)**: 7 Prüfschritte (A–G), Score 0–99, und ja – der Text wird wirklich umgeschrieben.
  Typische KI-Prosa liegt bei ca. 45 Punkten, nach der Korrektur bei 90+.
- **Bibliothek**: Suche, Buchdetails und vollständige Kapitel lesen. Ohne Anmeldung.
- **Mehrsprachig**: 中文, English, Español, Deutsch, Français, 日本語, Português, Русский.
  Die Sprache wird aus dem IP-Land bestimmt; `?lang=de` erzwingt eine Sprache.
- **GEO/SEO**: hreflang, Sitemap pro Sprache, llms.txt, robots.txt, JSON-LD und IndexNow sind implementiert.

## Schnellstart (MCP)

Node.js ≥ 18, kein `npm install` nötig (keine Abhängigkeiten).

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/pfad/zu/novelai/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- Lesen, Suchen und De-AI prüfen benötigen kein Konto.
- Schreiben (Outline, Kapitel, Bearbeiten) erfordert ein Autorenkonto – `auth_login` oder `auth_register` aufrufen;
  das Token wird in `~/.novelai-mcp-token.json` gespeichert (0600).
- Selbsttest: `node mcp/server.mjs --selftest`

## Dokumentation

- [Skill-Definition (SKILL.md)](../../SKILL.md)
- [GEO/SEO-Leitfaden (Chinese)](../GEO-SEO.md) · [English](../GEO-SEO.en.md)
- [Mehrsprachigkeit](../LANGUAGES.md) · [API-Referenz](../API.md)
- [MCP-Werkzeuge](../../mcp/README.md)

Lizenz: MIT.
