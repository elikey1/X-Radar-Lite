# X-Radar Lite｜云端情报雷达

**少消耗，多发现。**

追踪选定的公开 X 信源，把结果整理为本人 Google Drive 中的私有简报。[English](README.md)

1. **节省模型额度（Token-efficient）。** Grok 负责搜索、理解和摘要。Apps Script 负责解析、校验、去重、排版和归档，这些步骤不增加 LLM 调用。
2. **云端自动化（Cloud Automation）。** 本人授权并启用后，Grok Automations 按计划采集，Gmail 投递结果，Apps Script 在云端按独立时间表检查收件。
3. **无需自建服务器（Serverless）。** 运行使用 Grok 和 Google 托管服务，无需部署服务器或保持本地电脑常开。
4. **隐私优先（Privacy-first）。** 匹配的邮件和报告留在本人 Google 账号，简报归档到私有 Drive 文件夹，无外部中转。

## 为什么做这个项目

持续追踪一组 X 信源，每轮都要搜索、整理和归档。模型适合搜索、理解和摘要。协议校验、去重和固定格式的写档可以由脚本按规则完成。

Grok 仍使用平台额度。平台可按请求或搜索次数计量。有实际输入和输出 Token 时应单独记录，节省幅度随任务与账号方案变化。

## 架构对比

```mermaid
flowchart LR
    subgraph A["模型参与全流程的 Agent"]
        A1["模型搜索和摘要"] --> A2["Agent 调用模型辅助校验和排版"]
        A2 --> A3["Agent 整理和归档"]
    end
    subgraph B["X-Radar Lite 混合架构"]
        B1["Grok 搜索和摘要"] --> B2["Gmail 投递结构化结果"]
        B2 --> B3["Apps Script 校验、去重、排版、归档"]
    end
```

## 合成演示

![合成情报简报，显示示例情报与来源覆盖](demo/synthetic-brief.png)

<details>
<summary>查看使用合成数据的安装中心</summary>

![安装中心，显示示例信源和模拟状态](demo/synthetic-setup.png)

</details>

[打开离线演示](demo/index.html)

## 快速开始（Quick Start）

使用专用 Gmail 邮箱和全新、共享受限的 Sheets。先用独立校验文件核对发行 ZIP 的 SHA-256，再解压安装。

- **CLI。** 使用 Node.js 22 或更高版本。执行 `npm ci` 和 `npm run install:check`，随后按指南通过官方 clasp 登录并创建新 Sheets。
- **手动导入。** 新建私有 Sheets，把 `gas/` 中的文件和 Manifest 导入与表格绑定的 Apps Script 项目。
- **首次运行。** 初始化后默认为暂停。先完成传输挑战和真实采集验收，再启动接收。在 Grok 中单独配置计划任务。

[安装与排障指南](docs/INSTALL.md)

## 技术架构与文档

Grok 把结构化结果发到本人 Gmail。Apps Script 校验邮件，并在 Drive 归档为私有 JSON 和可离线阅读的 HTML。Sheets 控制台管理配置、接收状态和历史索引。

每天可以安排一轮或两轮，默认 Asia/Shanghai 的 10:00、22:00，每轮取实际启动前 24 小时。[XR-MAIL/1 协议](protocol/XR-MAIL-1.md) · [安装与本地验证](docs/INSTALL.md)

## 安全与运行边界

- **Gmail 只读授权可读取整个邮箱。** 脚本只处理严格匹配本实例的候选邮件，无发信或全盘 Drive 权限。使用专用 Gmail，并保持 Sheets 和档案为私有。[安全说明](SECURITY.md)
- 结构有效且覆盖未独立核验的批次保留 PREVIEW。有效搜索可以零结果。采集失败无法通过首次真实采集门禁。
- 搜索覆盖、连接器、账号支持和平台额度以本人环境为准。依赖自动运行前，先核实邮件送达及定时链路。

## Public Beta · v1.0.0-beta.1

原有架构已在生产中运行。Beta 已通过本地自动化和服务模拟测试。新账号安装、真实 OAuth、连接器与无人值守定时仍待社区实测。Google Sheets 一键复制模板尚未完成跨账号验证，请使用 CLI 或手动导入。

欢迎提供[安装问题](.github/ISSUE_TEMPLATE/installation.yml)、[采集与定时问题](.github/ISSUE_TEMPLATE/beta-test.yml)或[功能建议](.github/ISSUE_TEMPLATE/feature-request.yml)。反馈请去除凭据、账号信息、私人链接和真实邮件内容。[Beta 发布说明](RELEASE_NOTES.md)
