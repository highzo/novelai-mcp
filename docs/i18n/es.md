# aihumanstory · Skill de escritura de novelas con IA + MCP

Una **skill de agente** y un **servidor MCP** para escribir novelas largas en chino en **story.highzo.top**.
Escribir gratis, leer gratis: sin contrato, sin exclusividad, sin muro de pago.

[中文 README](../README.md) · [English README](../README.en.md)

## Qué hace

- **No escribe la novela de una sola vez**: primero crea un esquema (fichas de personajes, una regla del mundo que no se puede romper y los golpes de cada capítulo); después escribe en segundo plano, capítulo a capítulo: al menos 2.000 caracteres chinos por capítulo y 20.000 por libro.
- **Limpieza de «estilo IA» (去 AI 味)**: 7 controles (A–G), puntuación de 0 a 99 y reescritura real. Una prosa típica de IA ronda los 45 puntos; tras corregirla, 90+.
- **Biblioteca**: búsqueda, ficha del libro y lectura completa de capítulos. Sin cuenta.
- **Multilingüe**: 中文, English, Español, Deutsch, Français, 日本語, Português, Русский.
  El idioma se deduce del país de la IP; `?lang=es` lo fuerza.
- **GEO/SEO**: hreflang, sitemap por idioma, llms.txt, robots.txt, JSON-LD e IndexNow ya funcionando.

## Inicio rápido (MCP)

Node.js ≥ 18; no hace falta `npm install` (sin dependencias).

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/ruta/a/novelai/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- Leer, buscar y analizar el estilo no requieren cuenta.
- Escribir (esquema, capítulos, edición) requiere una cuenta de autor: llama a `auth_login` o `auth_register`;
  el token se guarda en `~/.novelai-mcp-token.json` (0600).
- Autocomprobación: `node mcp/server.mjs --selftest`

## Documentación

- [Definición de la skill (SKILL.md)](../../SKILL.md)
- [Guía GEO/SEO (chino)](../GEO-SEO.md) · [English](../GEO-SEO.en.md)
- [Implementación multilingüe](../LANGUAGES.md) · [Referencia de la API](../API.md)
- [Herramientas MCP](../../mcp/README.md)

Licencia: MIT.
