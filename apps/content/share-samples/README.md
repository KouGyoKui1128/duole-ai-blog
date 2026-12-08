# 好文共享的示例文章

`lib/share.ts` 在 `content/share/` 不存在或为空时读取这里的文章：本地开发、以及 ai-daily 产出第一批好文之前的线上站点都会用到它们。列表页会提示"示例数据"。

全部是虚构内容（作者、机构、链接都是编的，链接指向 example.com），用来覆盖页面的每种变体：英文全文 + 翻译、中文原文、论文摘要、仅摘要、翻译失败、X thread。

文件格式见 `docs/design/share.md` §6。`lib/share.ts` 只读取文件名是十六进制 id 的 `<id>.md`，所以这个 README 不会被当成好文。
