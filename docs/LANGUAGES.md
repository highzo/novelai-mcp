# 多语言实现（8 语言）

支持：`zh` 简体中文 · `en` English · `es` Español · `de` Deutsch · `fr` Français · `ja` 日本語 · `pt` Português · `ru` Русский。

## 1. 总览

| 层 | 文件 | 说明 |
| --- | --- | --- |
| 语言注册表 + IP 映射 + 目录加载 | `server/lang.go` | `LANGS`、`langInfo`、`normLang`、`countryLang`、`tc/tcN` |
| 请求语言判定 | `server/geo.go` | `langOfRequest` 优先级：`?lang=` → cookie → IP → `Accept-Language` → `en` |
| 服务端翻译目录 | `server/i18n_catalog.json`（`go:embed`） | 6 门非中英语言 × 189 条长文案，键 = **英文原文** |
| SSR 页面模板 | `server/seo.go` / `seo_pages.go` / `welcome.go` / `legal.go` | 每处文案 `tc(lang, 中文, English)`；数据表用 `loc{zh,en}` |
| 前端（App 内 SPA） | `app/src/utils/i18n.js` + `i18n.more.js` | `L(zh, en)`：zh→中文，en→英文，其余查 `I18N_MORE[lang][en]`，缺了回退英文 |
| 首次进入自动选语言 | `app/src/App.vue` | 启动时问 `/api/geo`（或带 `?lang=`），`normLang` 后 `setLang` |

## 2. 判定优先级

```
?lang=xx  >  cookie lang  >  IP 国家(api.ip.sb/geoip)  >  Accept-Language  >  en
```

- **IP 来源**：`https://api.ip.sb/geoip/` 主源，`ip-api.com`、`ipinfo.io` 依次兜底；结果内存缓存 24h。
- **代理头**：客户端 IP 取 `X-Real-IP` → `X-Forwarded-For` → `RemoteAddr`。
- **`/api/geo`** 返回 `{"ip","country","lang","source"}`，`source` 是上面五种来源之一（`ip:DE` 这种格式）。
- cookie 名 `lang`；前端切换语言时同时写 cookie、`<html lang>` 与 `localStorage`。

### 国家 → 语言（`countryLang`）

| 语言 | 主要国家/地区 |
| --- | --- |
| `zh` | CN HK MO TW SG MY |
| `en` | US GB AU CA NZ IE IN ZA NG PH … 以及**所有未列出的国家** |
| `de` | DE AT CH LI |
| `fr` | FR BE LU MC SN CI CM CD CG MG HT ML BF NE … |
| `es` | ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV UY CR PA NI PR … |
| `pt` | PT BR AO MZ CV GW ST TL |
| `ja` | JP |
| `ru` | RU BY KZ KG |

完整列表以 `server/lang.go` 的 `countryLang` 为准。

## 3. 服务端文案：`tc` 与 `loc`

```go
// zh 返回中文；en 返回英文；其他语言查目录（键 = 英文原文），缺了回退英文
func tc(lang, zh, en string) string

// 带占位符：{n} 等
func tcN(lang, zh, en string, n int) string

// SSR 数据表（卡片、步骤、FAQ、表格行）用二元组
type loc struct{ zh, en string }
func (p loc) t(lang string) string
```

- 新增一条文案：先把中文和英文写进 `tc(lang, "中文", "English")`，再把英文作为键加进 `i18n_catalog.json` 的 6 门语言。
- 缺译文不报错：`tc` 回退英文（这是设计好的降级）。
- `go:embed` 打包进二进制，不用带 json 文件部署。

## 4. 前端文案：`L` 三态

```js
import { L } from '@/utils/i18n'
L('写书', 'Write')      // zh → 写书；en → Write；de/fr/ja/pt/ru → 查 I18N_MORE，缺了 → Write
```

- `I18N_MORE` 由 `i18n.more.js` 导出：`{ de: { "Write": "Schreiben", … }, fr: {…}, ja: {…}, … }`，键同样是英文原文。
- 语言切换：`setLang(code)` 会 `normLang`，更新 `lang` ref、cookie、`<html lang>`、标题。
- 语言选择 UI：设置页 8 格网格（`settings.vue` 的 `v-for="l in LANGS"`）；写书页顶部 `lang-pill` 循环切换。
- 类型名（genres）和模型厂商说明也走 `L(...)`；服务端错误提示保持中文/英文双语关键语（避免翻译缺失误伤）。

## 5. SEO 侧（SSR）

- `pageDoc.head()` 自动输出：8 个 `hreflang` + `x-default`、按语言的 `canonical`、`og:locale`、`inLanguage` 全集。
- 非中文 canonical 带 `?lang=xx`；`/welcome` 宽屏页右上角保留中/英快捷切换，页脚有 8 语言链接。
- `sitemap.xml` 每页每语言一条 `<url>`，每条都带全量 `xhtml:link`。
- 法务页：`terms` / `privacy` 正文只有中文与英文，其他语言在页首显示蓝色提示条：
  *"This document is provided in English. In case of any discrepancy, the English version prevails."*

## 6. 新增一门语言（例如韩语 `ko`）

1. `server/lang.go`
   - `LANGS` 末尾加 `{Code:"ko", Native:"한국어", English:"Korean", HTML:"ko", OG:"ko_KR"}`；
   - `countryLang` 加 `"KR":"ko"`。
2. `server/i18n_catalog.json` 加 `"ko": { "<英文原文>": "韩语译文", … }`（可先只翻核心页，缺的自动回退英文）。
3. 前端：`app/src/utils/i18n.js` 的 `LANGS` 加一项；`app/src/utils/i18n.more.js` 加 `ko: { ... }`（可留空对象，回退英文）。
4. 重新构建前端与 Go 二进制并部署；`sitemap.xml`、`hreflang`、语言菜单会自动多出韩语，无需改模板。

## 7. 自测

```bash
# 服务端文案
curl -s https://story.highzo.top/library?lang=ja | grep -o '<h1[^>]*>[^<]*'
curl -s https://story.highzo.top/free-ai-novel-writer?lang=de | grep -o '<h1[^>]*>[^<]*'
curl -s https://story.highzo.top/terms?lang=de | grep -c 'English version prevails'
# hreflang 数量（8 + x-default = 9）
curl -s "https://story.highzo.top/book/n_xxx?lang=fr" | grep -c 'rel="alternate"'
# IP 判定
curl -s -H 'X-Real-IP: 84.128.255.1' http://127.0.0.1:8310/api/geo    # 预发布/本地
curl -s https://story.highzo.top/api/geo
# SPA 内语言（浏览器 localStorage.lang=de 或 ?lang=de）
```

## 8. 注意

- 前端 `L()` 查的是 `I18N_MORE[lang][英文]`，所以**英文原文必须与生成目录时一致**，改动英文键要同步重生成 `i18n.more.js`。
- 目录里的译文含 HTML 标签或 `{n}` 占位符时，翻译必须保留同样的标签序列与占位符（否则显示错位）。
- 新增语言不需要改 `sitemap` / `hreflang` 代码——它们读 `LANGS`。
