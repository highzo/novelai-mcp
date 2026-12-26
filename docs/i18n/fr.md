# aihumanstory · Compétence d'écriture de roman par IA + MCP

Une **compétence d'agent** et un **serveur MCP** pour écrire de longs romans en chinois sur **story.highzo.top**.
Écrire gratuitement, lire gratuitement — sans contrat, sans exclusivité, sans paywall.

[中文 README](../README.md) · [English README](../README.en.md)

## Ce que ça fait

- **Pas de roman d'un seul coup** : d'abord un plan (fiches personnages, une règle du monde à ne jamais briser, les battements de chapitres),
  puis l'écriture se fait en arrière-plan, chapitre par chapitre — au moins 2 000 caractères chinois par chapitre, 20 000 par livre.
- **Nettoyage « style IA » (去 AI 味)** : 7 contrôles (A–G), score de 0 à 99, et une vraie réécriture.
  Une prose IA typique obtient environ 45 ; après correction, 90+.
- **Bibliothèque** : recherche, fiche livre, lecture complète des chapitres. Sans compte.
- **Multilingue** : 中文, English, Español, Deutsch, Français, 日本語, Português, Русский.
  La langue est déduite du pays de l'IP ; `?lang=fr` force la langue.
- **GEO/SEO** : hreflang, sitemap par langue, llms.txt, robots.txt, JSON-LD et IndexNow sont en place.

## Démarrage rapide (MCP)

Node.js ≥ 18, aucun `npm install` nécessaire (aucune dépendance).

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/chemin/vers/novelai/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- Lire, chercher et vérifier le style ne demandent pas de compte.
- Écrire (plan, chapitres, édition) demande un compte auteur : appeler `auth_login` ou `auth_register` ;
  le jeton est enregistré dans `~/.novelai-mcp-token.json` (0600).
- Autotest : `node mcp/server.mjs --selftest`

## Documentation

- [Définition de la compétence (SKILL.md)](../../SKILL.md)
- [Guide GEO/SEO (chinois)](../GEO-SEO.md) · [English](../GEO-SEO.en.md)
- [Implémentation multilingue](../LANGUAGES.md) · [Référence API](../API.md)
- [Outils MCP](../../mcp/README.md)

Licence : MIT.
