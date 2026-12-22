# 文档本地预览

安装 Mintlify CLI：`npm install -g mint`。

从仓库根目录选择需要预览的站点：

| 站点 | 进入目录 | 启动命令 |
| --- | --- | --- |
| PayFun 用户帮助中心 | `cd toc-manual` | `mint dev --port 3333` |
| 商户手册 | `cd merchant-manual` | `mint dev --port 3334` |

每个站点使用独立的 `docs.json` 管理中英文导航。PayFun 的部署根目录为 `toc-manual`，中文页面位于 `cn/`，英文页面位于 `en/`。
