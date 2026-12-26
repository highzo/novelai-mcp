# aihumanstory · Skill de escrita de romances com IA + MCP

Uma **skill de agente** e um **servidor MCP** para escrever romances longos em chinês em **story.highzo.top**.
Escrever de graça, ler de graça — sem contrato, sem exclusividade, sem paywall.

[中文 README](../README.md) · [English README](../README.en.md)

## O que faz

- **Nada de escrever o romance de uma vez**: primeiro monta o esboço (fichas de personagens, uma regra do mundo que não pode ser quebrada e os beats de cada capítulo); depois escreve em segundo plano, capítulo por capítulo — pelo menos 2.000 caracteres chineses por capítulo e 20.000 por livro.
- **Limpeza de «cara de IA» (去 AI 味)**: 7 verificações (A–G), nota de 0 a 99 e reescrita de verdade. Prosa típica de IA fica em torno de 45; depois da correção, 90+.
- **Biblioteca**: busca, detalhes do livro e leitura completa dos capítulos. Sem conta.
- **Multilíngue**: 中文, English, Español, Deutsch, Français, 日本語, Português, Русский.
  O idioma vem do país do IP; `?lang=pt` força o idioma.
- **GEO/SEO**: hreflang, sitemap por idioma, llms.txt, robots.txt, JSON-LD e IndexNow implementados.

## Início rápido (MCP)

Node.js ≥ 18, sem `npm install` (nenhuma dependência).

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/caminho/para/novelai/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- Ler, buscar e analisar o estilo não exigem conta.
- Escrever (esboço, capítulos, edição) exige conta de autor: chame `auth_login` ou `auth_register`;
  o token fica em `~/.novelai-mcp-token.json` (0600).
- Autoteste: `node mcp/server.mjs --selftest`

## Documentação

- [Definição da skill (SKILL.md)](../../SKILL.md)
- [Guia GEO/SEO (chinês)](../GEO-SEO.md) · [English](../GEO-SEO.en.md)
- [Implementação multilíngue](../LANGUAGES.md) · [Referência da API](../API.md)
- [Ferramentas MCP](../../mcp/README.md)

Licença: MIT.
