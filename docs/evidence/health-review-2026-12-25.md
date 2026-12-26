# Reliability review — December 25, 2026

Interval: December 24 00:18:44.464 through December 26 00:18:44.464 UTC. Covers 48 hours and the full unreviewed interval, with a 2-minute 25-second overlap of the prior cutoff. Private evidence: `artifacts/private/health-review-20261225`.

| Measure | Previous | This interval |
| --- | ---: | ---: |
| Journeys | 8,639 | 8,639 |
| Failed journeys | 21 | 19 |
| Actual failed checks | 67 | 49 |
| Skipped dependencies | 36 | 24 |
| New #52 / #53 notifications | 0 / 0 | 2 / 0 |

No observation gaps over 45 seconds. Failures decreased but remain unresolved: 36 transport/response failures, six deadlines and seven failed HTTP outcomes. Forty-one failures ended in TLS, eight after connection establishment. Failed logout outcomes include three continuing authorizations and four unknowns; no access after acknowledged successful logout was observed. Historical reconciliation retains 17 unresolved prior-access groups (previously 15) and four evidence expirations. Expiration is not revocation. The review does not establish a monthly 99.99% SLO.

## Notification defect and remediation

The confirmed cleanup-freshness incident began December 24 02:02:25.912 UTC and closed after stable recovery at 02:06:02.913. Its exact responder turn ran from 02:02:45 to 02:06:27 and returned a valid `notify` disposition matching the durable receipt. It was not a missing investigation or overdue fallback. Nevertheless, the owner received a reviewed attention notice at 02:08:05 and a separate recovery at 02:08:27. Recovery was already known when the reviewed notice was admitted.

[PR #256](https://github.com/porchday/porchday/pull/256) coalesces that sequence into one reviewed notice explicitly stating recovery and remaining follow-up, retaining the full review summary. It requires a valid matching-incident review and a finite past closure timestamp. Active incidents retain their later recovery notice. Held recovery entries are also suppressed when restored outbox order is reversed; already admitted legacy events retain their semantics. Security escalation, fallback deadlines, raw failures and SLO measurement are unchanged.

An offline replay of the actual incident produces two messages with the prior implementation and one with the candidate. No live notification drill was sent. Sixty-four focused tests passed, including notify/blocked reviews, restart, outbox ordering, malformed/future closure times, active-incident recovery, message validation and full-length summaries. Workspace and maintained external-monitor typechecks passed. All seven retained review-required incident identities have valid matching dispositions. Human inbox receipt is not independently verified.

## New evidence on cleanup and transport causes

Three readiness 503s reported `cleanup_stale`. Exact monitor-to-edge-to-API parent correlations show successful journal database/storage reads and completed operations snapshots, without truncated spans. The responder observed cleanup age reaching 231 seconds and a gap in retained cleanup execution between 01:59 and 02:02:57. Cron enqueue spans continued; deployed queues and schedules matched canonical. Recovery was automatic, with no mutation replay or application deployment.

Read-only provider Queue metrics for 01:57–02:05 supply additional evidence: writes continued at two per minute; average backlog grew from one to five messages; the 02:03 read batch contained seven operations with average delivery lag about 87 seconds. Successful deletes followed, without recorded retries. Average reported consumer concurrency was two during 02:01 and 02:02. These are the provider's operation/backlog/concurrency metrics described in [Cloudflare Queue metrics](https://developers.cloudflare.com/queues/observability/metrics/).

This supports delayed queue processing despite continued enqueueing and reported active consumers. It does not distinguish a long-running consumer from provider dispatch delay or identify an internal cause. Aggregate accounting times are not per-message handler start times. Refreshed retained job traces do not explain the missing interval, and many queue traces dropped spans. Per-invocation wait/outcome evidence is still required before changing concurrency, retry or freshness settings.

All 19 failed journeys have the newly installed scheduling diagnostics: maximum timer delay ranges from 2 to 25ms, with wall-clock difference within ±1ms. Large multi-second monitor callback stalls are not supported for these observed failures. This does not establish the network/provider cause or exclude other OS/network delays.

There were 13 transport episodes across 14 failed journeys; five episodes also affected the independent status service. Of 77 completed connector-timeout attempts, 70 completed TCP within 500ms and seven consumed at least 1.5 seconds of the shared two-second connection budget. Five unfinished/other attempts remain separate. Four checks across four journeys had late TCP. Median episode spacing was 209.07 minutes, with no comparable interval within two minutes of that median; a fixed periodic cause is not established.

## Logout, traces and independent coverage

The December 25 20:58:43 logout returned 503 after its denial-publication phase reached exactly four seconds with R2 PUT still pending. Its journal guard completed in 74ms. Exact parent correlation is untruncated; the subsequent session check still authorized access. A pending write is not proof it never committed, and no ambiguous write was retried. The other continued authorizations followed failed transport logout attempts. The post-connection revocation deadline has no retained trace; its server-side cause is unknown. Historical pre-transaction auth query waits and database guard/CONNECTION_CLOSED/58000 investigations remain open.

Rolling sign-out metrics: one server error in 8,816 requests, p99 1,115ms (previously 874ms). Trace health: 9,591 retained last-day records, eight errors and 1,440 truncated records. Sampling, retention and background-span lifetimes limit inference; absent traces are not successful requests.

Nine GitHub backup runs succeeded, but maximum adjacent scheduling gap was 7.64 hours and trailing gap 0.94 hours. Latest run: [51863599406](https://github.com/porchday/porchday/actions/runs/51863599406). This remains inadequate independent coverage, not proof of application downtime. Mac observations had no corresponding coverage gaps.

## Remaining work

Keep #8 and #55 open. Continue causal work on queue consumer/dispatch latency, bounded pre-transaction auth queries, failed/unknown denial publication, and the Mac shared network path. Preserve unresolved-session evidence and improve independent backup scheduling. A reviewed recovery or fewer notifications does not resolve these causes. No alert threshold was relaxed.

## Release gates

[PR #256](https://github.com/porchday/porchday/pull/256) merged with candidate source `f7f76a0aa174e12c5024517a428098744019ac23`. Maintained `verifyReleaseCi` and `verifyProductionNativeParity` verified exact-source receipts before installation; workflow hashes matched the previously reviewed policy. All gates passed on attempt 1; no failed gate was bypassed.

- Full CI [51870263446](https://github.com/porchday/porchday/actions/runs/51870263446), plus the PR full suite [51870329497](https://github.com/porchday/porchday/actions/runs/51870329497).
- Secret scan [51870263463](https://github.com/porchday/porchday/actions/runs/51870263463).
- iOS simulator/tests/launch [51870263414](https://github.com/porchday/porchday/actions/runs/51870263414); macOS [51870263426](https://github.com/porchday/porchday/actions/runs/51870263426).

Hosted staging and production readiness passed. Native audit records operator-only scope with existing native capability implementation and physical-device/distribution follow-ups unchanged.

## Verified installation

Installed bundle SHA-256 `05c965a997763026e5875bca2892a89e1fd85908a60b87b05ceb568dc4ae036f`, source `f7f76a0aa174e12c5024517a428098744019ac23`, restarted December 26 00:35:23.583 UTC. Guarded installation used the shared SQLite/directory release lock, checked the merged PR head and exact bundle/configuration hashes, preserved session/incident history and a rollback bundle, gracefully stopped the prior daemon, and atomically installed the candidate. The old-to-new observation gap was 20.410 seconds. Configuration and provider/application deployments were unchanged.

All ten post-install journeys passed. The formal latest-nine window covered 81 checks over 160.020 seconds, including login, protected reads, logout/revocation and readiness; the earlier journey also passed. Actual daemon PID and bundle hash matched. Scheduling fields were present, with maximum observed timer delay 11ms. Both receiver inboxes were fresh and responder-ready, with no pending notifications. No new #52/#53 notice was found in the post-install audit. The canonical operator-Mac source was updated under lock after verification, preserving every provider/application field. Signed native distribution and physical-device acceptance are not claimed.
