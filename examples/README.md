# MCP 客户端配置样例

把样例里的 `/absolute/path/to/novelai/mcp/server.mjs` 换成你克隆本仓库后的真实绝对路径；
Windows 用正斜杠或双反斜杠（例如 `C:/tools/novelai/mcp/server.mjs`）。不需要 `npm install`。

| 客户端 | 文件 | 放到哪里 |
| --- | --- | --- |
| Claude Desktop | [`claude_desktop_config.json`](./claude_desktop_config.json) | macOS `~/Library/Application Support/Claude/claude_desktop_config.json`；Windows `%APPDATA%\Claude\claude_desktop_config.json` |
| Cursor | [`cursor.mcp.json`](./cursor.mcp.json) | 项目内 `.cursor/mcp.json` 或全局 `~/.cursor/mcp.json` |
| VS Code (Copilot / Cline 等) | [`vscode.mcp.json`](./vscode.mcp.json) | 项目内 `.vscode/mcp.json`（格式为 `servers` 而非 `mcpServers`） |

Claude Code（命令行）也可以直接加：

```bash
claude mcp add novelai --env NOVELAI_BASE=https://story.highzo.top -- node /absolute/path/to/novelai/mcp/server.mjs
```

## 用环境变量传 token（可选）

不想让 token 落在 `~/.novelai-mcp-token.json`，可以把它放进 `env`：

```jsonc
{
  "mcpServers": {
    "novelai": {
      "command": "node",
      "args": ["/absolute/path/to/novelai/mcp/server.mjs"],
      "env": {
        "NOVELAI_BASE": "https://story.highzo.top",
        "NOVELAI_TOKEN": "你的写作账号 token"
      }
    }
  }
}
```

不配 token 也能用：读、搜、去 AI 味都不需要登录；第一次写书时让 Agent 调 `auth_login` / `auth_register`，它会自动保存 token。

## 验证接通

1. 终端跑 `node mcp/server.mjs --selftest`，能看到 `"ok": true` 即网络与地址没问题。
2. 重启客户端，在工具列表里应看到 16 个 `novelai` 工具（`get_site_info … update_book`）。
3. 先让它只读试一次：`「搜一下书城里评分最高的 3 本书」`，再试写书：`「用悬疑开一本书，先给我看大纲」`。

## 常见问题

- **`node: command not found`**：客户端继承的 PATH 可能和终端不同，把 `command` 写成 `node` 的绝对路径（`which node` / `where node`）。
- **工具列表为空**：看客户端日志里的 stderr；多半是 `args` 路径写错或 Node < 18。
- **写书返回 login_required**：调 `auth_login` 或 `auth_register`，再重试。
- **`plan_book` 返回模型通道不可用**：服务端免费模型池故障或 Key 失效，换时间再试或在网页端「我的 → 模型」配自己的 OpenAI 兼容 Key。
