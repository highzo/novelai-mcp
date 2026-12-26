# aihumanstory · AI 小説執筆スキル + MCP

**story.highzo.top** の長編小説支援を、AI エージェントから使えるようにした **スキル** と **MCP サーバー**です。
無料で書けて、無料で読める。契約なし、独占なし、ペイウォールなし。

[中文 README](../README.md) · [English README](../README.en.md)

## できること

- **長編を一気に書かない**：まず人物・世界のルール・章立て（アウトライン）を作り、その後はバックグラウンドで一章ずつ執筆します。
  一章あたり 2,000 字以上、一冊 20,000 字以上。
- **AI っぽさ除去（去 AI 味）**：7 つの観点（A–G）で 0–99 点のスコアを付け、実際に書き換えます。典型的な AI 文は 45 点前後 → 修正後 90 点以上。
- **書庫（ライブラリ）**：検索、書籍詳細、章の全文閲覧。ログイン不要。
- **多言語対応**：中文 / English / Español / Deutsch / Français / 日本語 / Português / Русский。
  IP の国から言語を自動判定し、`?lang=ja` で強制指定も可能。
- **GEO/SEO**：hreflang、言語別 sitemap、llms.txt、robots.txt、構造化データ（JSON-LD）、IndexNow に対応。

## 使い方（MCP）

Node.js 18 以上。`npm install` は不要です（依存パッケージなし）。

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/path/to/novelai/mcp/server.mjs"],
      "env": { "NOVELAI_BASE": "https://story.highzo.top" }
    }
  }
}
```

- 閲覧・検索・去 AI 味はログイン不要。
- 執筆（アウトライン作成・連載執筆・編集）には正式な執筆アカウントが必要です。
  `auth_login` か `auth_register` を呼ぶと、トークンが `~/.novelai-mcp-token.json` に保存されます。
- セルフチェック：`node mcp/server.mjs --selftest`

## ドキュメント

- [スキル定義 SKILL.md](../../SKILL.md)
- [GEO/SEO ガイド（中国語）](../GEO-SEO.md) · [English](../GEO-SEO.en.md)
- [多言語の実装](../LANGUAGES.md) · [API リファレンス](../API.md)
- [MCP ツール一覧](../../mcp/README.md)

ライセンス：MIT。
