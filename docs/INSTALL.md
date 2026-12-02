# 安装与排障 / Installation and troubleshooting

**Public Beta · v1.0.0-beta.1**

原有架构已在生产中运行。本版本已通过本地自动化和服务模拟测试。新账号安装、真实 OAuth、Grok Gmail 连接器和无人值守运行仍待社区实测。首次使用请选择下方的 CLI 或手动导入，使用专用 Gmail 和全新的私有 Sheets。

The original architecture has run in production. This Beta passed local automation and service-mock tests. Fresh-account installation, live OAuth, the Grok Gmail connector, and unattended runs await community verification. Use the CLI or manual import with a dedicated Gmail account and a new private Sheet.

在 ZIP 与校验文件所在目录核对下载。校验通过后解压，进入解压后的项目目录。 Verify the ZIP alongside its checksum, then extract it and open the project directory.

```sh
shasum -a 256 -c X-Radar-Lite-v1.0.0-beta.1.zip.sha256
```

也可在支持的系统使用 `sha256sum -c X-Radar-Lite-v1.0.0-beta.1.zip.sha256`。 On systems with GNU Coreutils, use the same checksum file with `sha256sum -c`.

## 1 · CLI

1. 用于本次安装的 Google 账号须在 Apps Script 用户设置中启用 Apps Script API。使用 Node.js 22 或更高版本，在解包目录运行下列命令。 Enable the Apps Script API in your Apps Script user settings and use Node.js 22 or newer.
2. `npm ci` 安装锁定的依赖。`npm run install:check` 只检查上传文件与安装计划。后者为离线检查。前者可能需要访问 npm 注册表。 `npm ci` may download pinned dependencies. `npm run install:check` checks the file list and planned actions offline.
3. 在交互终端执行 `node installer/install.cjs --create`。安装器调用官方 clasp，预期申请 `script.projects`、`drive.file`、`userinfo.email`。在官方页面核对账号和权限。登录后输入 `CREATE NEW SHEET`。 Run the installer in an interactive terminal, review the three expected clasp scopes and account in Google’s official UI, then enter `CREATE NEW SHEET`.
4. 在浏览器核对新建脚本、容器、所有者，以及 Sheets 的共享为受限，再输入 `UPLOAD TO NEW SHEET`。如出现差异提示，核对后再确认。安装器只接收新目标，无现有脚本 ID 参数。打开新 Sheets 并刷新。 Verify the new project, container, owner, and Restricted sharing before entering `UPLOAD TO NEW SHEET`. Inspect the diff if prompted. The installer targets the newly created container. Open the new Sheet and reload it.

```sh
npm ci
npm run install:check
node installer/install.cjs --create
```

安装器退出时清理本次临时授权目录。需要撤销 Google 授权时，请在自己的 Google 账号设置处理。若 CLI 中途停止，只检查本次创建的新项目，或改用下方的手动导入。 The temporary clasp authorization directory is removed when the installer exits. Revoke access in your own Google Account settings if needed. If installation stops midway, inspect only the newly created project or use manual import.

## 2 · 手动导入 / Manual import

1. 新建本人拥有的 Sheets，确认常规访问为「受限」且没有其他协作者。打开「扩展程序 → Apps Script」，删除或清空初始示例代码。 Create a Sheet you own with Restricted general access and no collaborators. Open **Extensions → Apps Script**, then remove or clear the starter code.
2. 按发行包的 `gas/` 目录创建七个脚本文件 `Archive.gs`、`Config.gs`、`Core.gs`、`Installer.gs`、`Mail.gs`、`Report.gs`、`Ui.gs`，以及 HTML 文件 `Setup.html`，分别粘贴对应内容。 Create the seven script files and one HTML file with these exact names and copy the corresponding contents from `gas/`.
3. 在项目设置中启用显示 Manifest，将 `appsscript.json` 替换为发行包中的内容。核对 Gmail v1 和 Drive v3 高级服务，保存，回到 Sheets 刷新。 In Project Settings, enable display of the manifest and replace `appsscript.json` from the release. Verify the Gmail v1 and Drive v3 advanced services, save, and reload the Sheet.

## 3 · 初始化与运行 / Setup and operation

Apps Script 运行权限与 CLI 安装授权分开。运行清单预期 `gmail.readonly`、`drive.file`、`script.scriptapp` 和 `spreadsheets.currentonly`。**Gmail 只读授权可读取整个邮箱**。始终核对账号及权限。如遇未验证应用、组织策略或额外权限提示，暂停并检查。 Apps Script has a separate consent flow from the CLI. The runtime requests the four scopes above. **Gmail readonly can read the entire mailbox.** Review the account and scopes and stop if you encounter an unverified-app warning, an organizational policy restriction, or unexpected permissions.

1. 打开「X-Radar → 安装中心 / Setup」，点「检查状态」和「初始化私有实例」。确认状态为 `PAUSED`，且没有接收触发器。 Open the setup console, check the status, initialize the private instance, and verify that it is paused with no receiver trigger.
2. 填写主题和少量公开 X 信源，选择时区、语言和每日轮次，再点「保存并生成 Grok Prompt」。默认 Asia/Shanghai 10:00 与 22:00。每日一轮时留空第二轮。点「运行合成自检」核对合成样本的结果。 Enter a topic and a few public X accounts, choose the time zone, language and schedule, then save to generate the prompt. Leave the second time blank for one daily run. Run the synthetic self-check.
3. 在 Grok 中通过官方页面连接同一个专用 Gmail。点「生成传输挑战」，按生成内容发送整封邮件，再点「手动检查邮件」。同一封 Gmail 消息须同时有 `SENT` 和 `INBOX`。如果只收到任务通知、标签分属两封邮件或挑战超时，请先排查。每次生成新挑战都会使旧证据失效。 Connect the same Gmail account in Grok, send the full challenge email, and check manually. Both labels must be on the same message. Investigate notifications without the body, separate messages, or an expired challenge before continuing.
4. 用业务 Prompt 手动执行一轮真实采集，检查邮件，在「刷新历史」打开同批 JSON 和 HTML。覆盖未独立验证的可读批次显示 `PREVIEW`。有效搜索的零结果可以通过。全失败或零搜索调用不会通过真实采集门禁。 Run one live collection manually and inspect both archive files in history. Treat `PREVIEW` as unverified coverage. A successful search with zero results is valid. A failed collection cannot unlock scheduled receiving.
5. 手动链路通过后，自行确认「启动接收」，另在 Grok 启用计划任务。等下一计划时间自然执行后核对 Grok 记录、Gmail 邮件、Apps Script 时间触发器和归档双文件。接收端约每 15 分钟检查一次邮件。 After the manual checks pass, explicitly start the receiver and enable Grok scheduling separately. Confirm the next natural run across Grok, Gmail, Apps Script, and both archive files.
6. 保存新配置会暂停接收。同步更新 Grok Prompt，并用新配置重做真实采集检查。暂停 Grok 任务与暂停 Apps Script 接收为两项操作。卸载实例保留归档。 Saving a changed configuration pauses the receiver. Update the Grok prompt and repeat the live collection check. Stop Grok scheduling separately. Uninstalling the instance retains its archive.

## 排障与回退 / Troubleshooting and rollback

- 权限或 Google 服务错误时，先核对账号、Apps Script API、高级服务和授权范围。使用所有者账号打开私有历史。 Check the active account, APIs, and consent scopes for service errors. Use the owner account to open private archives.
- 送达或定时问题请使用仓库的 Beta 反馈模板，填写阶段和脱敏错误。切勿附上真实邮件正文、账号、挑战码或凭据。 Use the Beta feedback form for delivery and scheduling issues. Include the stage and a redacted error. Keep real email bodies, identities, challenge codes and credentials private.
- 升级前暂停两端并私下备份配置与归档。用新的私有 Sheets 先演练安装和合成自检。首版会保留原 schema。遇到不同 schema，请保留旧版并核查后再升级。 Before upgrading, pause both services and back up your configuration and archive privately. Rehearse in a new private Sheet. For a different schema, retain the previous version while reviewing migration.

## Google Sheets 复制模板 / Google Sheets copy template

一键复制模板仍待跨账号验证，当前请使用 CLI 或手动导入。 The one-click copy template awaits cross-account testing. Use the CLI or manual import.
