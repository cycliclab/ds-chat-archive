# DeepSeek Chat Archive

这是一个 Manifest V3 Chrome 扩展：它从当前活动页的顶部或底部开始，以一个可视区高度为滚动步长采集页面文本；对采集块去重，将 HTML 结构转换为 Markdown，下载文件并自动打开扩展内的 Markdown 浮窗预览。

对 `chat.deepseek.com`，推荐选择“自下而上”。DeepSeek 的长会话会虚拟化并丢弃远离视口的 DOM；本扩展每滚过一个视口并等待页面稳定后做一次快照，同时保留起点与终点快照，避免漏掉边界消息。

## 安装

1. 打开 Chrome 的 `chrome://extensions`。
2. 开启“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择本项目目录。
4. 打开 `chat.deepseek.com`，点击工具栏中的 `DeepSeek Chat Archive`，选择方向并开始。

“提取助手思维链”默认开启。导出的用户输入和 DeepSeek 回复分别使用 `[USER_PROMPT]` 与 `[DEEPSEEK_RESPONSE]` 成对标记；开启思维链后，推理与最终答案分别使用 `[DEEPSEEK_REASONING]` 与 `[DEEPSEEK_ANSWER]` 成对标记。关闭后，`.ds-think-content` 中的内容不会写入 Markdown。

## 行为与限制

- 只读取你点击开始时的当前标签页；不向任何服务器发送文本。
- Markdown 文件下载到 Chrome 的默认下载目录中的 `DeepSeek Chat Archive/`，完成后会打开只读浮窗，渲染 GFM 表格、任务列表和代码高亮。
- Markdown 渲染器及安全清理依赖全部打包在扩展内，预览过程不请求 CDN；HTML 输出经过 DOMPurify 清理。
- 去重键由角色和规范化后的 Markdown 内容生成，因此相同的页面导航元素不会重复写入。
- HTML 转 Markdown 保留标题、段落、强调、链接、图片、代码块、引用、列表和表格；站点特有的复杂组件会降级为其可见文本。
- 页面禁止扩展脚本执行、使用跨域 iframe，或在登录态变化后重新载入时，可能无法采集；采集前请确认页面已完成加载。

## 验证

运行 `npm test` 可验证去重、文件名处理、Markdown 文档骨架、GFM 渲染、代码高亮和危险 HTML 清理。

## 参考实现

滚动容器探测、滚动稳定等待与快照合并的实现思路参考并重新实现自 [ypyf/deepseek-chat-exporter](https://github.com/ypyf/deepseek-chat-exporter)（MIT）。本项目未复制其界面或完整导出代码。
