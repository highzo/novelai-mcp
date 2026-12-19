# 写作方法论来源

本目录的 md 是**提炼稿**，不是原文搬运：把开源 skill 的规则压成一句一条，方便塞进模型提示词。

| 本目录 | 来源仓库 | 原文件 | 许可 |
| --- | --- | --- | --- |
| 01-longform.md | [PenglongHuang/chinese-novelist-skill](https://github.com/PenglongHuang/chinese-novelist-skill) | references/guides/chapter-guide.md | MIT |
| 02-expand.md | 同上 | references/guides/content-expansion.md | MIT |
| 03-hook.md | 同上 | references/guides/hook-techniques.md | MIT |
| 04-dialogue.md | 同上 | references/guides/dialogue-writing.md | MIT |
| 05-character.md | 同上 | references/guides/character-building.md | MIT |
| 06-outline.md | 同上 | references/guides/plot-structures.md、chapter-guide.md | MIT |
| 去 AI 味铁律 | [Tomsawyerhu/Chinese-WebNovel-Skill](https://github.com/Tomsawyerhu/Chinese-WebNovel-Skill)、[zenstory-ai/oh-story-claudecode](https://github.com/zenstory-ai/oh-story-claudecode) | A–G 七门 / banned-words | MIT |

加载方式：`skills.go` 用 go:embed 把整个目录编进二进制，按 `when` 字段和 `budget` 字数预算挑片段注入提示词。
换一套方法论只要改这几个 md，不用动 Go 代码。
