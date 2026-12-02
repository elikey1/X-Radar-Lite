# XR-MAIL/1

Exactly one batch per message. A standalone `XR_BEGIN_V1` line precedes these four tables, with literal column headers in order. The subject carries routing separately.

| Record | Ordered columns |
| --- | --- |
| XR_META | type, version, run_id, test_data, roster_rev, window_start, window_end, sources, posts, calls |
| XR_POST | type, post_id, author, published_at, kind, parent_id, grade, project, task, summary, evidence, url |
| XR_COV | type, author, calls, raw_count, in_window, cap_hit, status, boundary, reason |
| XR_END | type, run_id, posts, sources, calls, marker |

The first cell of each data row is its record name. META version is `1`, test_data is `true` or `false`. END repeats the run and counts; marker is `XR_END_V1`. Include the POST header for an empty run. Separate header cells with Markdown pipes and do not put literal pipes or newline characters into fields. Gmail HTML tables and Markdown body are supported when the visible records agree.

All protocol datetimes are UTC ISO 8601 seconds. The window is exactly [T−24h,T), T being actual run start. Compute production run_id in the snapshot's IANA time zone as XR-YYYYMMDD-AM or XR-YYYYMMDD-PM, with 16:00 as the PM boundary. Synthetic runs use an XR-TEST identifier. Post and parent IDs are decimal strings; verify source, X post URL, and snowflake time. Only x.com or twitter.com status URLs matching author and ID may be read from the protocol; output links canonicalize to x.com.

POST kind is original, quote, or reply. Reply needs a parent; absent parent is `-`. Grades are A, B, C, D, U. A/B requires a concrete project and task. Evidence is author_claim, demo, repost_claim, or unknown. Summary length is 1–160 characters, project and task at most 100.

COV has exactly one receipt per normalized handle. Calls sum to the batch total; raw_count is at least in_window, and in_window matches that author's posts. cap_hit is yes, no, or unknown. Status is COMPLETE, EMPTY_COMPLETE, PARTIAL, UNKNOWN, FAILED, or IDENTITY_UNKNOWN. Reason is 1–160 characters. Boundary is a UTC timestamp or `-`. A complete claim requires no cap, a search call, and a boundary no later than window_start. Such claims use UNKNOWN for effective coverage and retain the reported label.

The subject `XR-Lite [instance] [revision]` uses a random instance ID and a digest of the normalized configuration. Route against the saved snapshot, compare the From and To mailboxes to the active account, and inspect SENT on the specific Gmail message. The one-time challenge also requires INBOX on that same message. An instance ID is public routing data. Gmail documents that SENT can also be assigned during API insertion with the user's From address. Neither label nor the envelope establishes cryptographic provenance. See [Gmail system labels](https://developers.google.com/workspace/gmail/api/guides/labels).

Valid structure yields PREVIEW in this release. Invalid structure, unknown snapshot, or incompatible MIME is quarantined with an error code. Debug and synthetic results stay out of formal history. Archives use the instance and Gmail message ID as a stable key, and the history lists only verified pairs with completion records.

## First live run

A structurally valid batch can still represent a failed collection. The local archive records `collectionOutcome` separately from XR-MAIL/1. `SEARCH_FAILED` keeps the batch and receipts available for diagnosis but cannot pass the first live-run check. `NO_RESULTS` requires zero posts plus at least one receipt with a positive call count and a status other than FAILED or IDENTITY_UNKNOWN. `HAS_RESULTS` requires a post from at least one such source. Valid empty and nonempty batches can qualify after the transport challenge. Their coverage remains unverified.
