# Reliability review — December 5, 2026

Review cutoff December 6 00:02:25.343 UTC; start December 4 00:01:50.333 UTC. Entire unreviewed interval (48 hours plus 35 seconds) covered. Private evidence: `artifacts/private/health-review-20261205`.

## Findings

8,640 Mac journeys contained 37 failed journeys (previous 17), 59 actual failed checks (previous 47), and 20 skipped dependent checks (previous 24). There were no observation gaps over 45 seconds and no access-after-acknowledged-logout violations. Four sustained detections correspond to four completed investigations. Eight #52 messages were delivered: three reviewed notices, one fallback, and four recoveries. #53 had no new comments. This is not an all-clear.

The largest new incident source was cleanup freshness: retained evidence confirms cleanup age 224 seconds and session-denial cleanup age 264 seconds. Cron enqueue spans succeeded while retained cleanup executions had multi-minute gaps, followed by resumed processing without intervention. This supports delivery/execution delay but does not identify the provider cause. Some queue traces are truncated and historical failed readiness issue lists were discarded. Health thresholds and privacy checks must not be relaxed to hide these gaps.

Five additional exact-trace groups were read: storage authorization reads around two seconds, a five-second journal read deadline, and a four-second denial publication deadline recur. One readiness 503 completed quickly without an error span; its original issue list is unavailable. Generic provider errors/pending spans still do not establish the historical database-guard or provider internal cause. Two failed logouts had subsequent continuing access, four were unconfirmed. Historical synthetic reconciliation retains 17 unresolved prior-access groups and six unconfirmed retention expirations; expiry is not revocation.

## Confirmed responder-delivery defect

The December 5 13:11 incident's unconfirmed watcher used ID `47b2e9d4-326f-4f66-bb2d-51c49174a51f`; its confirmed outbox event used `3ca7716a-5459-47bd-a2b9-52b7f4efc809`. The dispatcher failed to adopt the confirmed event ID before starting work. The exact responder turn completed at 13:15:46 with a valid `notify` disposition, but delivery searched the other ID and emitted a 15-minute fallback at 13:26:49. This was not an overdue investigator. Both original records and notifications remain retained; no duplicate notification or historical mutation replay was requested.

All four incident turn IDs were checked against daemon metadata and their exact final JSON dispositions; all completed with `notify`. Unconfirmed watcher records were audited separately from confirmed detections. At review time the daemon was running, production/staging receiver heartbeats were fresh and ready, and current inboxes/outbox were empty. The prior November parser repair remains valid. No inference turn was started by the read-only audit.

PR #253 fixes the confirmed-ID handoff before any responder turn is launched; dispatched/uncertain work is not relabeled. A regression reproduces the original mismatch before the fix and passes afterward. It also retains a bounded allowlist of readiness issue codes with an explicit unclassified flag, excluding arbitrary issue text, protected snapshots, credentials and response bodies. Tests preserve unhealthy verdicts for unknown/malformed issue lists and all existing security and fallback behavior. Local probe/policy/dispatch/review tests: 51 passed; external-monitor typecheck passed.

## Coverage and release scope

Six GitHub backup runs succeeded; maximum adjacent gap 8.92 hours, improved from 25.89 hours but still far from the configured five-minute cadence. Current provider inventory matched the canonical record. Last-day trace ingestion remained current (11,122 records, 85 error records, 1,465 truncated records). Rolling 49-hour aggregates retained 30 protected-readiness errors and 24 session-denial cleanup retries. Rolling windows, sampling and overlapping routes are not exact interval totals.

Candidate source `9a6f4ab57f93d0dddc594078032057fa24dba49a` changes only the bundled monitor's probe and dispatcher behavior; the bundle dependency diff against its previous installed source contains no unrelated application changes. Native parity explicitly audits operator-only scope. Hosted readiness parsing passed against staging and production without account mutations; these checks are not full hosted journeys. Exact-source full/native checks and gated installation evidence are recorded below when complete. No API/Worker/frontend configuration, threshold or privacy change is included.

## Gated installation

PR #253 merged after exact-source full CI 47585928872, secret scan 47585928806, iOS 47585928790 and macOS 47585928783 passed. The maintained CI/native-parity verifiers accepted the receipts. The ID-mismatch regression failed before the patch and passed afterward. Hosted readiness checks passed in staging and production; unknown/private issue text fault tests passed.

The independent Mac monitor restarted at December 6 00:24:05 UTC with bundle SHA-256 `0f13bd9987d1f0474df3671746474e18224bfc79d44a270f2ffd2070657a628c`. Installation held the shared deployment lock, checked idle incident/outbox state, gracefully stopped the old daemon, preserved historical records and synthetic-session evidence, and atomically installed the pinned bundle. Configuration and canonical Cloudflare deployment records were unchanged. No duplicate notification was queued and no historical incident was rewritten.

Post-install verification completed at December 6 00:27:36 UTC: nine full journeys / 81 checks passed over 160 seconds, including login/logout/revocation. New readiness fields were present and valid; active bundle hash matched the installed candidate; receiver heartbeats were fresh and ready; no pending notifications. The first new observation was 20.36 seconds after the last old observation, preserving collection continuity. The private verification helper initially referenced November's log; correcting its input to December's retained log verified the actual observations without changing their contents.

A one-time, non-drill GitHub backup run 47587628928 on merged source `8b7a8e328f2e7ea300d05597dc2034356d8ddb9f` passed two journeys with the new fields and no open incident. #52 still contained exactly the same eight review-interval messages, with none added during installation. That manual success does not repair unreliable scheduled coverage.

The notification identity defect and missing readiness-code evidence are remediated. Queue delivery/execution delays, storage tails, historical database-guard cause and synthetic-session reconciliation debt remain open in #8/#55. A current healthy window does not resolve them.
