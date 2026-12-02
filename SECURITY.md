# Security and privacy

Use the security reporting channel designated by the maintainer once published. Before a channel is designated, report findings privately to the project owner. Share version, symptom, and a minimal synthetic example. Keep real mail, cookies, tokens, archive links, and Google identifiers out of reports.

- Authenticate in Google and Grok through their official interfaces. Apps Script uses Gmail readonly, drive.file, trigger management, and current-spreadsheet access. Gmail readonly can read the whole mailbox. Use a dedicated mailbox and keep the Sheets copy and archive restricted.
- The runtime uses non-secret instance subjects, exact mailbox matching and Gmail per-message labels for filtering. Mail and post content are untrusted. HTML is escaped and offline, links are restricted to matching X status paths, and the Sheets UI does not write user text into cells.
- Review verified delivery, coverage quality and original facts independently. Suspend collection if account, sharing, or connector behavior changes.
- If sensitive material was exposed, pause distribution, revoke or rotate affected authorization, review sharing and activity, and then remove exposed copies under the owner's direction.
