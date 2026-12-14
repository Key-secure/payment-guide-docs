# 商户文档检查

在仓库根目录使用 Node.js 24：

```sh
npm --prefix tools/docs-lint ci --ignore-scripts
node --test tools/docs-lint/lint.test.mjs
npm --prefix tools/docs-lint run lint
```

检查范围为 merchant-manual，错误按文件、行号和类别输出，退出码为 1。

- link：检查 Markdown 链接、图片、静态 href/src 和 docs.json 导航的本地目标文件，不检查外部网址、动态表达式和页内锚点。
- JSON：解析 JSON 文件、json 代码块和单引号 --data/--data-raw 示例；示例不能只有 {}、[] 或 null。
- MDX：解析 MDX、GFM 和 YAML 页头，兼容 Mintlify 的标题 ID。不能代替页面预览。
- api：以两种语言详情页的 api 页头为准，核对清单主表、按方法索引、快速导航、业务流程中的方法与路径，以及详情页 curl --request/--url。模拟接口允许仅列出部分。检查文档内部一致性，不请求后端。

GitHub Actions 在 PR、推送 main 或手动触发时运行。如需阻止未通过检查的 PR 合并，请在 main 分支规则中要求 docs-lint 成功。
