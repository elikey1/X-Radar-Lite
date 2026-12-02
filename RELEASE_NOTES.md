# X-Radar Lite v1.0.0-beta.1 · Public Beta

**Less AI usage. More intelligence. / 少消耗，多发现。**

X-Radar Lite uses Grok to find and summarize updates from public X accounts. Gmail delivers the response, and Apps Script applies fixed rules, deduplicates, and saves private HTML and JSON in Google Drive without making model calls. After setup, Grok and Apps Script can run on their own cloud schedules.

X-Radar Lite 让 Grok 搜索并摘要指定公开 X 信源。Gmail 投递结果，Apps Script 按规则校验、去重，将 HTML 和 JSON 归档到自己的 Google Drive。确定性处理无需调用模型。完成配置并启用后，Grok 与 Apps Script 可分别在云端定时运行。

## Verification / 验证范围

| Scope / 范围 | Status / 状态 |
| --- | --- |
| Original architecture / 原有架构 | Has run in production / 已在生产中运行 |
| Open-source Beta / 开源 Beta | Automated local tests and service-mock scenarios passed / 已通过本地自动化和服务模拟测试 |
| Cloud use with a fresh account / 新账号云端使用 | Installation, OAuth, live Gmail connector, live collection, and unattended runs await community verification / 安装、OAuth、连接器、真实采集及无人值守运行仍待社区实测 |
| One-click Sheets template / Sheets 一键复制模板 | Cross-account testing pending / 跨账号验证待完成 |

Grok search and generation use the platform allowance. Record observed allowance changes in the units shown and actual token counts only when available. Savings vary with the workload and plan.

Grok 搜索与生成仍消耗平台额度。请按平台显示的单位记录额度变化，只有平台提供实际 Token 数量时才另行记录。节省幅度取决于任务和订阅方案。

## Install and report / 安装与反馈

- Verify the ZIP with its companion SHA-256 file, then use the CLI or import the same files manually into a new private Sheet. Start with a dedicated Gmail account because Gmail readonly can read the entire mailbox. [Installation guide](docs/INSTALL.md)
- 核对 ZIP 的 SHA-256 后，使用 CLI 或手动导入全新私有 Sheets。Gmail 只读授权可读取整个邮箱，请使用专用账号。[安装指南](docs/INSTALL.md)
- The Beta feedback form asks for the installation route and stage, redacted OAuth or connector errors, collection and scheduling outcomes, and any observed platform allowance change. Keep email contents, private identities, credentials, and archive links out of the report.
- 请在 Beta 反馈中填写安装方式、失败阶段、OAuth 或连接器脱敏错误、采集与定时结果，以及可观察的额度变化。请勿提交邮件正文、私人身份、凭据或归档链接。

[English README](README.md) · [中文 README](README_CN.md) · [Synthetic brief / 合成简报](demo/index.html) · [Installation / 安装](.github/ISSUE_TEMPLATE/installation.yml) · [Runtime / 运行](.github/ISSUE_TEMPLATE/beta-test.yml) · [Suggestions / 建议](.github/ISSUE_TEMPLATE/feature-request.yml)
