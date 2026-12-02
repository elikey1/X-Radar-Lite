# X-Radar Lite

**Less AI usage. More intelligence.**

Follow selected public X accounts and read the results as a private brief in your Google Drive. [中文](README_CN.md)

1. **Token-efficient.** Grok searches, interprets, and summarizes. Apps Script parses, validates, deduplicates, formats, and archives the results without additional LLM calls.
2. **Cloud Automation.** After you authorize and enable it, Grok Automations collects on its schedule, Gmail delivers results, and Apps Script checks for mail on a separate schedule.
3. **Serverless.** The workflow uses hosted Grok and Google services. You have no server to deploy or local computer to keep running.
4. **Privacy-first.** Matched mail and reports stay in your Google account. The runtime writes to a private Drive folder and uses no external relay.

## Why we built it

Monitoring a short list of X accounts takes recurring work. Search and summarization benefit from a model. Applying the same protocol rules, checking for duplicates, and writing the same report format are repeatable tasks that Apps Script can handle.

Grok still uses its platform allowance. The platform may count requests or searches, and actual input and output tokens are separate when reported. Savings vary by workload and account plan.

## Workflow comparison

```mermaid
flowchart LR
    subgraph A["Model-assisted workflow"]
        A1["Model searches and summarizes"] --> A2["Agent uses model for validation and formatting"]
        A2 --> A3["Agent organizes and archives results"]
    end
    subgraph B["X-Radar Lite hybrid workflow"]
        B1["Grok searches and summarizes"] --> B2["Gmail delivers structured results"]
        B2 --> B3["Apps Script validates, deduplicates, formats and archives"]
    end
```

## Synthetic demo

![Synthetic brief showing sample posts and coverage](demo/synthetic-brief.png)

<details>
<summary>See the setup console with synthetic data</summary>

![Setup console with sample sources and simulated status](demo/synthetic-setup.png)

</details>

[Open the offline demo](demo/index.html)

## Quick Start

Use a dedicated Gmail mailbox and a fresh, restricted Google Sheet. Verify the release ZIP with its companion SHA-256 file and extract it before installation.

- **CLI.** Use Node.js 22 or newer. Run `npm ci` and `npm run install:check`, then follow the guide for the official clasp sign-in and creation of a new Sheet.
- **Manual import.** Create a private Sheet and import the files from `gas/`, including the manifest, into its bound Apps Script project.
- **First run.** Setup starts paused. Complete the transmission challenge and a live collection check before starting the receiver. Configure Grok scheduling separately.

[Installation and troubleshooting guide](docs/INSTALL.md)

## Architecture and reference

Grok sends structured results to your Gmail. Apps Script validates the message and archives private JSON and standalone HTML in Drive. The Sheets console manages configuration, receiver state, and history.

Schedule one or two runs daily. The defaults are 10:00 and 22:00 in Asia/Shanghai, each with a rolling 24-hour window. [XR-MAIL/1 protocol](protocol/XR-MAIL-1.md) · [Local verification commands and setup](docs/INSTALL.md)

## Security and operating limits

- **Gmail readonly can read the entire mailbox.** The runtime processes only messages that match the instance. It has no mail-send or full Drive scope. Use a dedicated mailbox and keep the Sheet and archive private. [Security policy](SECURITY.md)
- A structurally valid batch remains PREVIEW while coverage lacks independent evidence. A successful search may return zero results. A failed collection cannot pass the first live-run check.
- Search coverage, connector availability, account eligibility, and platform allowances vary. Verify delivery and scheduling in your environment.

## Public Beta · v1.0.0-beta.1

The original architecture has run in production. This Beta has passed local automated and service-mock tests. Fresh-account installation, real OAuth and connector behavior, and unattended runs await community verification. The Google Sheets one-click copy template still needs cross-account verification. Use the CLI or manual import.

Share sanitized feedback about [installation](.github/ISSUE_TEMPLATE/installation.yml), [collection and scheduling](.github/ISSUE_TEMPLATE/beta-test.yml), or [feature suggestions](.github/ISSUE_TEMPLATE/feature-request.yml). Keep credentials, account details, private links, and real mail out of issues. [Beta release notes](RELEASE_NOTES.md)
