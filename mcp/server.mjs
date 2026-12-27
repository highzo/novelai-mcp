#!/usr/bin/env node
/**
 * aihumanstory-mcp — zero-dependency MCP server for aihumanstory (story.highzo.top)
 *
 * Transport : stdio (newline-delimited JSON-RPC 2.0)   [default]
 *             http  (POST /mcp)                        [--http <port>]
 * Runtime   : Node.js >= 18 (global fetch), no npm install needed.
 *
 * Permissions: read tools are public and need no credentials. Write tools require a
 * writer account token and can only modify that account's own books. Admin endpoints
 * are never exposed to MCP.
 *
 * Env (new names take precedence; legacy NOVELAI_* kept for compatibility):
 *   AIHUMANSTORY_BASE        default https://story.highzo.top
 *   AIHUMANSTORY_TOKEN       writer account token (optional; or use auth_login / auth_register)
 *   AIHUMANSTORY_TOKEN_FILE  default ~/.aihumanstory-mcp-token.json
 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const VERSION = "3.0.0";
const SERVER_NAME = "aihumanstory-mcp";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = (
  process.env.AIHUMANSTORY_BASE ||
  process.env.NOVELAI_BASE ||
  "https://story.highzo.top"
).replace(/\/+$/, "");
const TOKEN_FILE =
  process.env.AIHUMANSTORY_TOKEN_FILE ||
  process.env.NOVELAI_TOKEN_FILE ||
  path.join(os.homedir(), ".aihumanstory-mcp-token.json");

const LANGS = [
  { code: "zh", native: "中文" },
  { code: "en", native: "English" },
  { code: "es", native: "Español" },
  { code: "de", native: "Deutsch" },
  { code: "fr", native: "Français" },
  { code: "ja", native: "日本語" },
  { code: "pt", native: "Português" },
  { code: "ru", native: "Русский" },
];

/* ------------------------------------------------------------------ token */

const envToken = () => process.env.AIHUMANSTORY_TOKEN || process.env.NOVELAI_TOKEN || "";
let token = envToken();
let cachedUser = null;

function loadToken() {
  if (envToken()) return;
  const candidates = [
    TOKEN_FILE,
    path.join(os.homedir(), ".novelai-mcp-token.json"), // legacy fallback
  ];
  for (const file of candidates) {
    try {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      if (j && typeof j.token === "string" && j.token) {
        token = j.token;
        cachedUser = j.user || null;
        return;
      }
    } catch {
      /* keep trying */
    }
  }
}

function saveToken(tok, user) {
  token = tok;
  cachedUser = user || null;
  if (envToken()) return; // env wins, never persist over it
  try {
    fs.writeFileSync(
      TOKEN_FILE,
      JSON.stringify({ token: tok, user: cachedUser, base: BASE }, null, 2),
      { mode: 0o600 }
    );
  } catch {
    /* best effort: token still works for this process */
  }
}

function clearToken() {
  token = "";
  cachedUser = null;
  if (envToken()) return;
  try {
    fs.unlinkSync(TOKEN_FILE);
  } catch {
    /* ignore */
  }
}

/* -------------------------------------------------------------------- api */

async function api(method, p, body, opts = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth !== false && token) headers.Authorization = "Bearer " + token;

  let res;
  try {
    res = await fetch(BASE + p, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(opts.timeout || 120000),
    });
  } catch (e) {
    throw new Error(`无法连接 ${BASE} (${method} ${p})：${e.message}`);
  }

  const txt = await res.text();
  let data;
  try {
    data = txt ? JSON.parse(txt) : {};
  } catch {
    data = { raw: txt.slice(0, 500) };
  }

  if (!res.ok) {
    const reason = data.error || data.message || data.code || txt.slice(0, 200);
    const err = new Error(`HTTP ${res.status} ${method} ${p}：${reason}`);
    err.status = res.status;
    err.code = data.code;
    err.data = data;
    throw err;
  }
  return data;
}

/** Throws a friendly hint when the server says "login required to write". */
function explainWriteError(e) {
  if (e && (e.code === "login_required" || e.status === 403)) {
    return new Error(
      "这个操作需要正式写作账号（游客只能读）。请调用 auth_register 或 auth_login 登录后再试。\n" +
        "A writer account is required. Call auth_register or auth_login first."
    );
  }
  if (e && e.status === 401) {
    return new Error(
      "未登录或登录已失效。请调用 auth_login（已有账号）或 auth_register（注册）后重试。\n" +
        "Not logged in. Call auth_login or auth_register."
    );
  }
  return e;
}

async function writerApi(method, p, body, opts = {}) {
  try {
    return await api(method, p, body, opts);
  } catch (e) {
    throw explainWriteError(e);
  }
}

/* ---------------------------------------------------------------- helpers */

const ok = (obj) => ({
  content: [
    {
      type: "text",
      text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2),
    },
  ],
});
const fail = (msg) => ({
  content: [{ type: "text", text: String(msg) }],
  isError: true,
});

function pickBook(n, lang) {
  const en = lang && lang !== "zh";
  return {
    id: n.id,
    title: (en && n.titleEn) || n.title,
    titleZh: n.title,
    titleEn: n.titleEn || "",
    author: n.author,
    genre: n.genre,
    tags: n.tags || [],
    status: n.status,
    cover: n.cover,
    chapters: n.chapterCount,
    words: n.words,
    blurb: (en && n.blurbEn) || n.blurb,
    likes: n.likes,
    collects: n.collects,
    reads: n.reads,
    url: `${BASE}/book/${n.id}${en ? "?lang=" + lang : ""}`,
    updatedAt: n.updatedAt,
  };
}

function pageLinks(lang) {
  const l = !lang || lang === "zh" ? "" : `?lang=${encodeURIComponent(lang)}`;
  return {
    home: `${BASE}/${lang && lang !== "zh" ? "?lang=" + encodeURIComponent(lang) : ""}`,
    app: `${BASE}/?app=1${lang ? "&lang=" + encodeURIComponent(lang) : ""}`,
    library: `${BASE}/library${l}`,
    landing: `${BASE}/free-ai-novel-writer${l}`,
    welcome: `${BASE}/welcome${l}`,
    terms: `${BASE}/terms${l}`,
    privacy: `${BASE}/privacy${l}`,
  };
}

const METHOD_FILES = {
  longform: "01-longform.md",
  expand: "02-expand.md",
  hook: "03-hook.md",
  dialogue: "04-dialogue.md",
  character: "05-character.md",
  outline: "06-outline.md",
};

function readMethod(topic) {
  const dir = path.join(HERE, "..", "references");
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
    : [];
  if (!topic || topic === "index") {
    return (
      "可用方法论 topic：\n" +
      Object.entries(METHOD_FILES)
        .map(([k, f]) => `- ${k} → references/${f}`)
        .join("\n") +
      `\n\n当前仓库 references/：${files.join(", ") || "(未找到，请确认完整克隆了仓库)"}`
    );
  }
  const file = METHOD_FILES[topic];
  if (!file) return `未知 topic：${topic}。可用：${Object.keys(METHOD_FILES).join(", ")}`;
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) return `找不到 ${full}，请确认完整克隆了仓库。`;
  return fs.readFileSync(full, "utf8");
}

/* ------------------------------------------------------------------ tools */

const LANG_ENUM = LANGS.map((l) => l.code);

const TOOLS = [
  {
    name: "get_site_info",
    description:
      "获取站点的多语言入口地址、支持语言、公开页面。Get multilingual entry links, supported languages and public pages of the site.",
    inputSchema: {
      type: "object",
      properties: {
        lang: { type: "string", enum: LANG_ENUM, description: "界面语言，默认 zh" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const lang = a.lang || "zh";
      return ok({
        site: BASE,
        name: "aihumanstory · AI 写小说",
        languages: LANGS,
        recommendedLang: lang,
        pages: pageLinks(lang),
        api: {
          site: `${BASE}/api/public/site`,
          books: `${BASE}/api/public/books`,
          collections: `${BASE}/api/public/collections`,
          stories: `${BASE}/api/public/stories`,
          storyRandom: `${BASE}/api/public/stories/random`,
          jokes: `${BASE}/api/public/jokes`,
          jokeRandom: `${BASE}/api/public/jokes/random`,
          search: `${BASE}/api/public/search?q=`,
          searchWeb: `${BASE}/api/public/search/web?q=`,
          knowledgeQuery: `${BASE}/api/public/knowledge/query?q=`,
          genres: `${BASE}/api/public/genres`,
          openapi: `${BASE}/openapi.json`,
          feeds: { rss: `${BASE}/feed.xml`, atom: `${BASE}/atom.xml`, json: `${BASE}/feed.json` },
          health: `${BASE}/api/health`,
          geo: `${BASE}/api/geo`,
          deaiScan: `${BASE}/api/deai/scan`,
          deaiFix: `${BASE}/api/deai/fix`,
          sitemap: `${BASE}/sitemap.xml`,
          llms: `${BASE}/llms.txt`,
          robots: `${BASE}/robots.txt`,
        },
      });
    },
  },
  {
    name: "search_books",
    description:
      "搜索书城里的书。Search books in the public library. 返回精简书目（标题/作者/类型/字数/章数/简介/链接）。",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "关键词（书名/作者/简介/标签）" },
        genre: { type: "string", description: "类型代码，如 fantasy / mystery / romance / scifi 等" },
        status: { type: "string", enum: ["all", "serial", "done"], description: "连载/完结" },
        sort: {
          type: "string",
          enum: ["hot", "updated", "new", "collect", "read", "words"],
          description: "排序：hot 综合热度（默认）/ updated 最近更新 / new 最新上架 / collect 收藏 / read 阅读 / words 字数",
        },
        lang: {
          type: "string",
          enum: LANG_ENUM,
          description: "输出偏好语言：非 zh 时优先返回 titleEn / blurbEn",
        },
        limit: { type: "number", description: "最多返回条数，默认 10，最大 50" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams();
      if (a.q) qs.set("q", a.q);
      if (a.genre) qs.set("genre", a.genre);
      if (a.status) qs.set("status", a.status);
      if (a.sort) qs.set("sort", a.sort);
      const data = await api("GET", "/api/novels" + (qs.toString() ? "?" + qs : ""), undefined, {
        auth: false,
      });
      const limit = Math.min(Math.max(Number(a.limit) || 10, 1), 50);
      const list = (data.novels || []).slice(0, limit).map((n) => pickBook(n, a.lang));
      return ok({ total: data.total ?? list.length, returned: list.length, sort: data.sort, books: list });
    },
  },
  {
    name: "get_book",
    description:
      "获取一本书的详情与章节目录；full=true 时附带人物档案（bible）、伏笔（threads）与章纲（beats），需要作者本人的 token。",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "书籍 id，如 n_xxxx" },
        full: { type: "boolean", description: "是否返回人物档案与章纲" },
        lang: { type: "string", enum: LANG_ENUM, description: "标题/简介偏好语言" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(a) {
      const data = await api(
        "GET",
        `/api/novels/${encodeURIComponent(a.id)}${a.full ? "?full=1" : ""}`
      );
      const n = data.novel || {};
      const out = {
        ...pickBook(n, a.lang),
        chapterList: (n.chapters || []).map((c) => ({
          index: c.index,
          title: c.title,
          words: c.words,
          updatedAt: c.updatedAt,
        })),
      };
      if (a.full) {
        out.bible = n.bible || null;
        out.beats = n.beats || null;
      }
      return ok(out);
    },
  },
  {
    name: "read_chapter",
    description: "读取某一章的正文。Read one chapter's full text.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "书籍 id" },
        index: { type: "number", description: "章节序号，从 0 开始" },
      },
      required: ["id", "index"],
      additionalProperties: false,
    },
    async run(a) {
      const idx = Math.max(0, Math.floor(Number(a.index) || 0));
      const data = await api("GET", `/api/novels/${encodeURIComponent(a.id)}/chapters/${idx}`, undefined, {
        auth: false,
      });
      const c = data.chapter || {};
      return ok({
        bookId: a.id,
        index: data.index,
        total: data.total,
        title: c.title,
        words: c.words,
        body: c.body,
      });
    },
  },
  {
    name: "scan_ai_flavor",
    description:
      "去 AI 味体检：对一段中文文本做 A–G 七关扫描，返回人味分（0–99，越高越像人写）、命中项与改写建议。免费公开接口，不需要登录。",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "待检测的文本（建议 200 字以上）" },
      },
      required: ["text"],
      additionalProperties: false,
    },
    async run(a) {
      const text = String(a.text || "");
      if (text.trim().length < 20) return fail("文本太短，至少给一段话。");
      const r = await api("POST", "/api/deai/scan", { text }, { auth: false, timeout: 60000 });
      const gates = (r.gates || []).map((g) => ({
        id: g.id,
        hits: g.count,
        examples: (g.items || []).slice(0, 3).map((it) => ({ from: it.from, to: it.to, ctx: it.ctx })),
      }));
      return ok({
        score: r.score,
        verdict: r.score >= 85 ? "很像人写" : r.score >= 65 ? "还可以，仍有 AI 痕迹" : "AI 味偏重",
        words: r.words,
        charset: r.chars,
        paragraphs: r.paras,
        avgSentenceChars: r.avgSent,
        dialogueRatio: r.dialogue,
        totalHits: r.totalHits,
        gates,
      });
    },
  },
  {
    name: "fix_ai_flavor",
    description:
      "去 AI 味修复：按「整句→整分句→词→标点」顺序修掉 AI 腔，返回修改后的文本、前后人味分与修改日志。Fix AI-flavored Chinese prose and return the cleaned text.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "待修复的文本" },
      },
      required: ["text"],
      additionalProperties: false,
    },
    async run(a) {
      const text = String(a.text || "");
      if (text.trim().length < 20) return fail("文本太短，至少给一段话。");
      const r = await api("POST", "/api/deai/fix", { text }, { auth: false, timeout: 60000 });
      return ok({
        text: r.text,
        before: r.before,
        after: r.after,
        changes: r.changes,
        words: r.words,
        trimRatio: r.trimRatio,
        log: (r.log || []).slice(0, 20),
      });
    },
  },
  {
    name: "get_writing_method",
    description:
      "读取长篇写作方法论（中文）：一章骨架 longform / 凑字六加法 expand / 章末钩子 hook / 对话四层 dialogue / 人物档案 character / 长篇结构 outline。",
    inputSchema: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          enum: ["index", ...Object.keys(METHOD_FILES)],
          description: "主题；不传返回目录",
        },
      },
      additionalProperties: false,
    },
    async run(a) {
      return ok(readMethod(a.topic || "index"));
    },
  },
  {
    name: "auth_register",
    description:
      "注册正式写作账号（写书、生成大纲、连写都需要正式账号，游客只读）。成功后 token 会保存到本机 ~/.aihumanstory-mcp-token.json。",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "笔名（最多 20 字）" },
        account: { type: "string", description: "账号，≥4 字符，不能有空格（邮箱/手机号/自定）" },
        password: { type: "string", description: "密码，≥6 位" },
      },
      required: ["name", "account", "password"],
      additionalProperties: false,
    },
    async run(a) {
      const r = await api("POST", "/api/auth/register", {
        name: a.name,
        account: a.account,
        password: a.password,
      });
      if (r.token) saveToken(r.token, r.user);
      return ok({ ok: true, user: r.user, tokenSaved: !process.env.NOVELAI_TOKEN, prefs: r.prefs || null });
    },
  },
  {
    name: "auth_login",
    description: "登录已有写作账号，保存 token 到本机，之后即可写书 / 生成大纲 / 连写。",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "账号" },
        password: { type: "string", description: "密码" },
      },
      required: ["account", "password"],
      additionalProperties: false,
    },
    async run(a) {
      const r = await api("POST", "/api/auth/login", { account: a.account, password: a.password });
      if (r.token) saveToken(r.token, r.user);
      return ok({ ok: true, user: r.user, tokenSaved: !process.env.NOVELAI_TOKEN, prefs: r.prefs || null });
    },
  },
  {
    name: "whoami",
    description: "查看当前登录的账号与是否可写书。",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run() {
      if (!token) return ok({ loggedIn: false, hint: "调用 auth_login 或 auth_register" });
      const r = await api("GET", "/api/me");
      cachedUser = r.user || r;
      return ok({ loggedIn: true, canWrite: !(r.user || r).guest, user: r.user || r, prefs: r.prefs || null });
    },
  },
  {
    name: "my_books",
    description: "列出当前账号写的书。List books authored by the logged-in account.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run() {
      const r = await writerApi("GET", "/api/mine");
      const list = (r.novels || []).map((n) => pickBook(n, "zh"));
      return ok({ total: list.length, books: list });
    },
  },
  {
    name: "plan_book",
    description:
      "开新书：只排大纲，不动笔写正文。返回新书的 id、人物档案 bible（想要/怕/瞒/习惯动作）、不能破的规则 rule、章纲 beats，以及梗概 synopsis。耗时 30–120 秒，需要正式写作账号。",
    inputSchema: {
      type: "object",
      properties: {
        genre: { type: "string", description: "类型代码，如 fantasy / mystery / romance / scifi / urban / history" },
        idea: { type: "string", description: "灵感/一句话设定；留空由模型自定" },
        tone: { type: "string", description: "基调：cold / warm / lit / punchy" },
        pov: { type: "string", description: "视角：first / third" },
        chapters: { type: "number", description: "目标章数（4–60），默认按字数估算" },
        chapterWords: { type: "number", description: "单章目标字数，最低 2000" },
        bookWords: { type: "number", description: "整本目标字数，最低 20000" },
        title: { type: "string", description: "指定书名（可选，模型会严格遵守）" },
        hero: { type: "string", description: "指定主角名（可选）" },
        hero2: { type: "string", description: "指定第二重要角色名（可选）" },
        blurb: { type: "string", description: "指定故事简介（可选，模型必须照这个写）" },
      },
      required: ["genre"],
      additionalProperties: false,
    },
    async run(a) {
      const body = {
        genre: a.genre || "fantasy",
        idea: a.idea || "",
        tone: a.tone || "",
        pov: a.pov || "",
        chapters: Number(a.chapters) || 0,
        chapterWords: Number(a.chapterWords) || 0,
        bookWords: Number(a.bookWords) || 0,
        title: a.title || "",
        hero: a.hero || "",
        hero2: a.hero2 || "",
        blurb: a.blurb || "",
      };
      const r = await writerApi("POST", "/api/ai/book", body, { timeout: 600000 });
      if (r.demo) {
        return fail(
          `开书失败：模型通道当前不可用或返回无法解析（${r.reason || "demo"}）。\n` +
            "这不是你账号的问题。请稍后重试，或在网页端「我的 → 模型」配置自己的模型 Key 后再用。"
        );
      }
      const n = r.novel || {};
      return ok({
        demo: false,
        model: r.model,
        novelId: n.id,
        title: n.title,
        titleEn: n.titleEn,
        genre: n.genre,
        tags: n.tags,
        cover: n.cover,
        chapterWords: r.chapterWords,
        bookWords: r.bookWords,
        chaptersPlanned: r.chapters,
        synopsis: r.synopsis,
        bible: r.bible || n.bible,
        beats: (r.beats || n.beats || []).map((b, i) => ({
          no: i + 1,
          title: b.title,
          goal: b.goal,
          cost: b.cost,
          hook: b.hook,
        })),
        next: "调用 start_write 开始连写（服务端后台逐章写，不是一次长请求）",
      });
    },
  },
  {
    name: "start_write",
    description:
      "开始后台连写 N 章：立刻返单号 code、剩余秒数 remainingSec、预计完成时间 finishAt、建议轮询间隔 checkAfter。同一本书已有任务在跑时不会重复起，而是复用返回（reused=true）。每章 ≥2000 字，约 2–5 分钟，请用 write_status 轮询，不要重复调用。",
    inputSchema: {
      type: "object",
      properties: {
        novelId: { type: "string", description: "书籍 id（先 plan_book 或已有书）" },
        chapters: { type: "number", description: "这次连写几章，默认 1，最多 60" },
        extra: { type: "string", description: "给写作助手的额外要求（可选），如「这一章多一点对话」" },
      },
      required: ["novelId"],
      additionalProperties: false,
    },
    async run(a) {
      const r = await writerApi("POST", "/api/write/start", {
        novelId: a.novelId,
        chapters: Math.min(Math.max(Number(a.chapters) || 1, 1), 60),
        extra: a.extra || "",
      });
      return ok({
        message: r.message,
        reused: !!r.reused,
        throttled: !!r.throttled,
        job: r.job,
        next: "调用 write_status 轮询进度；用 job.id 或直接不传参数取当前任务",
      });
    },
  },
  {
    name: "write_status",
    description:
      "查询连写任务进度（percent / step / chapterNow / remainingSec / state / stopping）。不传 jobId 时返回当前账号正在跑的任务；没有则返回 null。stopping=true 表示已收到停下指令、正在写完当前章。",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string", description: "任务 id（j_xxx），不传则查当前任务" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const r = a.jobId
        ? await writerApi("GET", `/api/write/job/${encodeURIComponent(a.jobId)}`)
        : await writerApi("GET", "/api/write/current");
      const j = r.job;
      if (!j) return ok({ job: null, hint: "当前没有在跑的写作任务" });
      return ok({
        job: j,
        stateZh:
          j.state === "running"
            ? "写作中"
            : j.state === "done"
            ? "已完成"
            : j.state === "stopped"
            ? "已停止"
            : j.state,
        hint: j.state === "running" ? `建议 ${j.checkAfter || 30} 秒后再查一次` : undefined,
      });
    },
  },
  {
    name: "stop_write",
    description:
      "停止一个正在跑的连写任务：立即返回 stopping=true，服务端会把当前这一章写完保存后停下，不再开新章；已写完的章节不会丢。",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string", description: "任务 id（j_xxx）" },
      },
      required: ["jobId"],
      additionalProperties: false,
    },
    async run(a) {
      const r = await writerApi("POST", `/api/write/stop/${encodeURIComponent(a.jobId)}`, {});
      return ok(r);
    },
  },
  {
    name: "update_book",
    description:
      "修改自己书的元信息：书名、简介、类型、标签、封面、是否完结/发布。Update book metadata.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "书籍 id" },
        title: { type: "string" },
        titleEn: { type: "string" },
        blurb: { type: "string" },
        blurbEn: { type: "string" },
        genre: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        cover: { type: "string", description: "封面：渐变代号 #a|#b|首字 或 /covers/xxx.jpg" },
        published: { type: "boolean" },
        finished: { type: "boolean", description: "作者手动标记完结" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(a) {
      const body = {};
      for (const k of ["title", "titleEn", "blurb", "blurbEn", "genre", "cover", "published", "finished"]) {
        if (a[k] !== undefined) body[k] = a[k];
      }
      if (a.tags !== undefined) body.tags = a.tags;
      if (!Object.keys(body).length) return fail("至少给一个要修改的字段。");
      const r = await writerApi("PATCH", `/api/novels/${encodeURIComponent(a.id)}`, body);
      return ok({ ok: true, novel: r.novel ? pickBook(r.novel, "zh") : r });
    },
  },
  /* ---- 公开只读工具（无需鉴权，来自 /api/public/*） ---- */
  {
    name: "list_genres",
    description:
      "公开只读：列出全部分类及公开作品数、分类页与 API 地址。List all genres with public book counts. No login required.",
    inputSchema: {
      type: "object",
      properties: { lang: { type: "string", enum: LANG_ENUM, description: "分类名语言，默认 zh" } },
      additionalProperties: false,
    },
    async run(a) {
      const r = await api("GET", "/api/public/genres" + (a.lang ? "?lang=" + a.lang : ""), undefined, { auth: false });
      return ok(r);
    },
  },
  {
    name: "list_authors",
    description:
      "公开只读：列出公开作品的作者、粉丝数与作品数，可分页。List public authors with follower and book counts. No login required.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "最多返回条数，默认 30，最大 100" },
        q: { type: "string", description: "按笔名筛选（可选）" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const r = await api("GET", "/api/public/books?limit=100", undefined, { auth: false });
      const map = new Map();
      for (const b of r.books || []) {
        const au = b.author || {};
        const key = au.id || au.name;
        if (!key) continue;
        if (a.q && !String(au.name || "").toLowerCase().includes(String(a.q).toLowerCase())) continue;
        const e = map.get(key) || {
          id: au.id || "",
          name: au.name,
          url: au.url || "",
          followers: au.followers || 0,
          books: [],
        };
        e.books.push({ id: b.id, title: b.displayTitle || b.title, url: b.url });
        map.set(key, e);
      }
      const authors = [...map.values()].map((e) => ({ ...e, bookCount: e.books.length }));
      const limit = Math.min(Math.max(Number(a.limit) || 30, 1), 100);
      return ok({ total: authors.length, returned: Math.min(limit, authors.length), authors: authors.slice(0, limit) });
    },
  },
  {
    name: "get_rankings",
    description:
      "公开只读：获取公开作品排行榜（综合热度 / 阅读 / 字数 / 最新）。Get public book rankings. No login required.",
    inputSchema: {
      type: "object",
      properties: {
        by: { type: "string", enum: ["hot", "reads", "words", "new", "updated"], description: "排行维度，默认 hot" },
        limit: { type: "number", description: "返回条数，默认 10，最大 50" },
        lang: { type: "string", enum: LANG_ENUM, description: "标题语言偏好" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const sort = a.by || "hot";
      const limit = Math.min(Math.max(Number(a.limit) || 10, 1), 50);
      const qs = new URLSearchParams({ sort, limit: String(limit) });
      if (a.lang) qs.set("lang", a.lang);
      const r = await api("GET", "/api/public/books?" + qs.toString(), undefined, { auth: false });
      return ok({ by: sort, total: r.total, books: (r.books || []).map((b) => pickBook(b, a.lang)) });
    },
  },
  {
    name: "get_latest_books",
    description:
      "公开只读：获取最近更新的公开作品。Get latest updated public books. No login required.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "返回条数，默认 10，最大 50" },
        lang: { type: "string", enum: LANG_ENUM, description: "标题语言偏好" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const limit = Math.min(Math.max(Number(a.limit) || 10, 1), 50);
      const qs = new URLSearchParams({ sort: "new", limit: String(limit) });
      if (a.lang) qs.set("lang", a.lang);
      const r = await api("GET", "/api/public/books?" + qs.toString(), undefined, { auth: false });
      return ok({ total: r.total, books: (r.books || []).map((b) => pickBook(b, a.lang)) });
    },
  },
  /* ---- 登录后写作工具（强制鉴权，只能改自己的作品） ---- */
  {
    name: "create_chapter",
    description:
      "登录后写作：给自己的书新增一章（可指定标题与正文，或留空由服务端起草）。需要正式账号 token，且只能改自己的作品；重复提交相同标题与正文时幂等跳过。",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "自己的书籍 id" },
        title: { type: "string", description: "章节标题（可选）" },
        body: { type: "string", description: "章节正文（可选，留空则仅建占位章）" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(a) {
      if (!token) return fail("需要登录：请先调用 auth_login 或 auth_register。");
      const detail = await writerApi("GET", `/api/novels/${encodeURIComponent(a.id)}?full=1`);
      const chapters = (detail.novel && detail.novel.chapters) || [];
      const last = chapters[chapters.length - 1];
      if (a.title && a.body && last && (last.title || "") === a.title && (last.body || "") === a.body) {
        return ok({ ok: true, idempotent: true, message: "相同章节已存在，未重复创建。", index: chapters.length - 1 });
      }
      const r = await writerApi("POST", `/api/novels/${encodeURIComponent(a.id)}/chapters`, {
        title: a.title || "",
        body: a.body || "",
      });
      return ok({ ok: true, idempotent: false, chapter: r.chapter, index: r.index, total: r.total });
    },
  },
  {
    name: "translate_book",
    description:
      "登录后写作：把整本公开/自己的书翻译成指定语言（正文独立存放，不覆盖原著）。需要正式账号 token 且只能操作自己的作品；后台逐章翻译、逐章落盘，可中断续接。",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "自己的书籍 id" },
        lang: { type: "string", enum: LANG_ENUM.filter((l) => l !== "zh"), description: "目标语言代码，如 en / ja / es / de / fr / pt / ru" },
      },
      required: ["id", "lang"],
      additionalProperties: false,
    },
    async run(a) {
      if (!token) return fail("需要登录：请先调用 auth_login 或 auth_register。");
      const r = await writerApi("POST", `/api/novels/${encodeURIComponent(a.id)}/translate`, { lang: a.lang });
      return ok({ ok: true, job: r.job || r, next: "用 GET /api/translate/job/{id} 查询进度（或在网页端编辑器查看）" });
    },
  },
  {
    name: "publish_book",
    description:
      "登录后写作：把自己的书公开发布到书城或撤回为草稿（published=true/false），幂等。需要正式账号 token，只能改自己的作品；不包含任何管理员下架/封禁能力。",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "自己的书籍 id" },
        published: { type: "boolean", description: "true 公开发布，false 撤回草稿" },
      },
      required: ["id", "published"],
      additionalProperties: false,
    },
    async run(a) {
      if (!token) return fail("需要登录：请先调用 auth_login 或 auth_register。");
      const r = await writerApi("PATCH", `/api/novels/${encodeURIComponent(a.id)}`, { published: !!a.published });
      return ok({ ok: true, published: !!a.published, novel: r.novel ? pickBook(r.novel, "zh") : r });
    },
  },

  /* ---------- 第五轮：开放书城 / 经典故事 / 短故事 / 笑话 / 双搜索 ---------- */
  {
    name: "get_collections",
    description:
      "获取书城栏目与数量统计：开放小说(open)、经典故事(classics)、原创小说(original)、短故事(short)、笑话(jokes)，以及各栏目页面与 API 地址。Get library collections, counts and entry URLs.",
    inputSchema: {
      type: "object",
      properties: { lang: { type: "string", enum: LANG_ENUM, description: "语言，默认 zh" } },
      additionalProperties: false,
    },
    async run(a) {
      const data = await api("GET", "/api/public/collections" + (a.lang ? "?lang=" + a.lang : ""), undefined, { auth: false });
      return ok(data);
    },
  },
  {
    name: "list_stories",
    description:
      "检索世界经典故事、短故事与幼儿睡前故事（公有领域或本站原创授权），附出处、版权、寓意、字数与朗读时长。Search world classics, short and bedtime stories with source, license, moral and duration.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "关键词" },
        collection: { type: "string", enum: ["classics", "short"], description: "classics 经典故事 / short 短故事" },
        type: { type: "string", description: "类型：bedtime / fable / fairy_tale / myth / idiom / folktale / legend / history / science" },
        country: { type: "string", description: "文化来源代码，如 cn / gr / de / dk / no / uk" },
        limit: { type: "number", description: "最多条数，默认 20，最大 100" },
        mode: { type: "string", enum: ["compact", "short", "full"], description: "compact 低 Token 模式（不含正文）" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams();
      for (const k of ["q", "collection", "type", "country", "mode"]) if (a[k]) qs.set(k, a[k]);
      qs.set("limit", String(Math.min(Math.max(Number(a.limit) || 20, 1), 100)));
      const data = await api("GET", "/api/public/stories?" + qs, undefined, { auth: false });
      return ok({ total: data.total, returned: (data.stories || []).length, stories: data.stories || [] });
    },
  },
  {
    name: "get_story",
    description:
      "获取单篇故事全文、分段、来源与版权、寓意与相关故事，适合机器人朗读或讲故事。Get one story's full text, paragraphs, source, license, moral and related stories.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "故事 id" } },
      required: ["id"],
      additionalProperties: false,
    },
    async run(a) {
      const data = await api("GET", "/api/public/stories/" + encodeURIComponent(a.id), undefined, { auth: false });
      return ok(data);
    },
  },
  {
    name: "random_story",
    description:
      "随机获取一篇故事供机器人/语音助手直接讲述，支持按类型与朗读时长筛选、排除指定 id。Get a random story to tell, optionally by type and max duration.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "故事类型，如 bedtime / fable / fairy_tale" },
        collection: { type: "string", enum: ["classics", "short"] },
        durationMax: { type: "number", description: "最长朗读秒数，如 180" },
        exclude: { type: "string", description: "排除的故事 id（避免连续重复）" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams();
      for (const k of ["type", "collection", "durationMax", "exclude"]) if (a[k] !== undefined && a[k] !== "") qs.set(k, String(a[k]));
      const data = await api("GET", "/api/public/stories/random" + (qs.toString() ? "?" + qs : ""), undefined, { auth: false });
      return ok(data);
    },
  },
  {
    name: "list_jokes",
    description:
      "检索笑话库（谐音、脑筋急转弯、儿童笑话、冷笑话等），供机器人讲笑话。Search the joke library by type or keyword.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "关键词" },
        type: { type: "string", description: "类型：one_liner / pun / riddle / kids / dad / wordplay / observational / knock_knock" },
        limit: { type: "number", description: "最多条数，默认 20，最大 100" },
        mode: { type: "string", enum: ["compact", "short", "full"], description: "compact 低 Token 模式" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams();
      for (const k of ["q", "type", "mode"]) if (a[k]) qs.set(k, a[k]);
      qs.set("limit", String(Math.min(Math.max(Number(a.limit) || 20, 1), 100)));
      const data = await api("GET", "/api/public/jokes?" + qs, undefined, { auth: false });
      return ok({ total: data.total, returned: (data.jokes || []).length, jokes: data.jokes || [] });
    },
  },
  {
    name: "random_joke",
    description:
      "随机获取一条笑话供机器人/语音助手直接讲述，支持按类型筛选、排除指定 id。Get a random joke to tell.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "笑话类型" },
        exclude: { type: "string", description: "排除的笑话 id" },
      },
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams();
      for (const k of ["type", "exclude"]) if (a[k]) qs.set(k, a[k]);
      const data = await api("GET", "/api/public/jokes/random" + (qs.toString() ? "?" + qs : ""), undefined, { auth: false });
      return ok(data);
    },
  },
  {
    name: "search_web",
    description:
      "全网搜索并用 AI 基于真实检索结果归纳主题（不复制第三方受版权保护的全文）。结果均标注 origin=web、isLocal=false，与本站收录严格区分。Web search with AI summary from real snippets only.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "搜索关键词" },
        ai: { type: "boolean", description: "是否用 AI 归纳，默认 true" },
        limit: { type: "number", description: "最多条数，默认 10" },
      },
      required: ["q"],
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams({ q: a.q, ai: a.ai === false ? "0" : "1", limit: String(Math.min(Math.max(Number(a.limit) || 10, 1), 30)) });
      const data = await api("GET", "/api/public/search/web?" + qs, undefined, { auth: false, timeout: 120000 });
      return ok(data);
    },
  },
  {
    name: "knowledge_query",
    description:
      "统一知识查询：一次返回本站收录的小说、故事、笑话与人物/来源节点，全部可回溯到带明确许可的来源。Unified knowledge query across local novels, stories, jokes and characters.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "查询主题" },
        include_sources: { type: "boolean", description: "是否附来源说明，默认 true" },
      },
      required: ["q"],
      additionalProperties: false,
    },
    async run(a) {
      const qs = new URLSearchParams({ q: a.q, include_sources: a.include_sources === false ? "0" : "1" });
      const data = await api("GET", "/api/public/knowledge/query?" + qs, undefined, { auth: false });
      return ok(data);
    },
  },
];

const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

/* ------------------------------------------------------------- json-rpc */

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

async function handleRpc(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return { jsonrpc: "2.0", id: msg && msg.id !== undefined ? msg.id : null, error: { code: -32600, message: "Invalid Request" } };
  }
  const isNotification = msg.id === undefined || msg.id === null;
  const { method, params = {} } = msg;

  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });

  switch (method) {
    case "initialize": {
      const asked = params.protocolVersion;
      const protocolVersion = PROTOCOLS.includes(asked) ? asked : "2024-11-05";
      return reply({
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: VERSION },
        instructions:
          "aihumanstory MCP：公开只读工具无需登录，涵盖小说（search_books / get_book / read_chapter / list_genres / list_authors / get_rankings / get_latest_books / get_site_info）、" +
          "开放书城栏目（get_collections）、世界经典与短故事（list_stories / get_story / random_story）、笑话（list_jokes / random_joke）、" +
          "本站与全网双搜索（search_web / knowledge_query）、去 AI 味（scan_ai_flavor / fix_ai_flavor / get_writing_method）。" +
          "机器人讲故事：random_story / random_joke 直接返回可朗读全文；search_web 仅基于真实摘要归纳，不复制第三方全文，结果标注 origin=web。" +
          "写作工具（auth_register / auth_login / plan_book / start_write / write_status / stop_write / update_book / create_chapter / translate_book / publish_book）需正式账号 token，只能修改自己的作品，绝不开放管理员权限。" +
          "写中文长篇小说：先 plan_book 排大纲，再 start_write 后台连写，write_status 轮询。",
      });
    }
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return isNotification ? null : reply({});
    case "tools/list": {
      const PUBLIC_READ = new Set([
        "get_site_info", "search_books", "get_book", "read_chapter",
        "list_genres", "list_authors", "get_rankings", "get_latest_books",
        "scan_ai_flavor", "fix_ai_flavor", "get_writing_method",
        "get_collections", "list_stories", "get_story", "random_story",
        "list_jokes", "random_joke", "search_web", "knowledge_query",
      ]);
      const USER_READ = new Set(["whoami", "my_books", "write_status"]);
      return reply({
        tools: TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: {
            readOnlyHint: PUBLIC_READ.has(t.name) || USER_READ.has(t.name),
            destructiveHint: false,
            openWorldHint: true,
            access: PUBLIC_READ.has(t.name) ? "public" : USER_READ.has(t.name) ? "user-read" : "user-write",
          },
        })),
      });
    }
    case "tools/call": {
      const tool = TOOL_MAP.get(params.name);
      if (!tool) {
        return reply({
          content: [{ type: "text", text: `未知工具：${params.name}` }],
          isError: true,
        });
      }
      try {
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const result = await tool.run(args);
        return reply(result);
      } catch (e) {
        return reply(fail(`调用失败：${e && e.message ? e.message : e}`));
      }
    }
    default:
      if (isNotification) return null;
      return {
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}

/* ---------------------------------------------------------------- stdio */

function serveStdio() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  const send = (obj) => {
    if (!obj) return;
    process.stdout.write(JSON.stringify(obj) + "\n");
  };
  rl.on("line", async (line) => {
    const s = line.trim();
    if (!s) return;
    let msg;
    try {
      msg = JSON.parse(s);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    try {
      const res = await handleRpc(msg);
      send(res);
    } catch (e) {
      if (msg && msg.id !== undefined && msg.id !== null) {
        send({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: String(e && e.message) } });
      }
    }
  });
  rl.on("close", () => process.exit(0));
}

/* ----------------------------------------------------------------- http */

function serveHttp(port) {
  const server = http.createServer(async (req, res) => {
    const send = (code, obj) => {
      const body = JSON.stringify(obj);
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "content-type, authorization, mcp-session-id",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") return send(204, {});
    if (req.method === "GET" && req.url === "/healthz") {
      return send(200, { ok: true, server: SERVER_NAME, version: VERSION, base: BASE });
    }
    if (req.method === "POST" && (req.url === "/mcp" || req.url === "/")) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", async () => {
        let msg;
        try {
          msg = JSON.parse(raw || "{}");
        } catch {
          return send(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        }
        try {
          const out = Array.isArray(msg)
            ? (await Promise.all(msg.map(handleRpc))).filter(Boolean)
            : await handleRpc(msg);
          if (out === null || (Array.isArray(out) && out.length === 0)) return send(202, {});
          send(200, out);
        } catch (e) {
          send(500, { jsonrpc: "2.0", id: msg && msg.id !== undefined ? msg.id : null, error: { code: -32603, message: String(e && e.message) } });
        }
      });
      return;
    }
    send(404, { error: "not found. POST /mcp with JSON-RPC 2.0, or GET /healthz" });
  });
  server.listen(port, () => {
    process.stderr.write(`[${SERVER_NAME}] HTTP bridge on http://127.0.0.1:${port}/mcp  (base ${BASE})\n`);
  });
}

/* ------------------------------------------------------------------ main */

loadToken();
const args = process.argv.slice(2);

if (args[0] === "--http") {
  const port = Number(args[1]) || 3030;
  serveHttp(port);
} else if (args[0] === "--selftest") {
  // Quick smoke test against the configured site; never prints the token.
  try {
    const h = await api("GET", "/api/health", undefined, { auth: false });
    const g = await api("GET", "/api/geo", undefined, { auth: false });
    const s = await api("POST", "/api/deai/scan", { text: "夜很深了，他缓缓地走进了房间，心中充满了无尽的复杂情绪。" }, { auth: false });
    console.log(JSON.stringify({ base: BASE, health: h, geo: { country: g.country, lang: g.lang, source: g.source }, deaiScore: s.score, hasToken: !!token }, null, 2));
    process.exit(0);
  } catch (e) {
    console.error("selftest failed:", e.message);
    process.exit(1);
  }
} else {
  serveStdio();
}
