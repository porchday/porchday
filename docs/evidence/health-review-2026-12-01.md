# Reliability review — December 1, 2026

Reviewed November 30 00:02:15.670 through December 2 00:02:15.670 UTC: a full 48 hours including a four-minute overlap before the previous cutoff. Both November and December observation files were included. Private evidence: `artifacts/private/health-review-20261201`. Recovery is not resolution.

## Interval comparison

| Measure | Previous | This review |
| --- | ---: | ---: |
| Journeys | 8,662 | 8,639 |
| Failed journeys | 18 | 22 |
| Actual failed checks | 41 | 55 |
| Skipped dependent checks | 24 | 28 |
| HTTP 503 checks | 1 | 4 |
| New #52/#53 notifications | 0 | 0 |
| Mac observation gaps over 45 seconds | 0 | 0 |

Forty checks failed at transport/response, eight at a deadline and seven with HTTP outcomes. Of all actual failed checks, 41 retained TLS as the connection stage, three DNS and eleven an established connection. These stages do not establish router/WAN/provider causation. No access-after-acknowledged-logout violation was observed. Failures remain recorded even though they did not meet sustained actionable-detection criteria.

Replay yielded no confirmed detection; no new durable incident records were present. Both aggregate receiver heartbeats were fresh and responder-ready, with empty inboxes and no pending notifications. The independent Mac daemon was running with the same verified PR #247 bundle. No newly confirmed detection was missing a dispatch or review. Existing policy/dispatch regression tests preserve sustained outage, immediate security and responder fallback behavior. Four GitHub backup runs succeeded, but their maximum adjacent gap grew to 17.15 hours; they are not continuous independent coverage. The latest run's retained log was inspected. Mac coverage was continuous across rollover.

## Causal investigation and new evidence

Exact trace reads succeeded for all four 503 journeys; an initial read-only query failure was retried and retained as a collection limitation. The logout on November 30 11:27 UTC again failed quickly: denial publication 158 ms, R2 PUT error 81 ms, negative reconciliation read 77 ms. This matches the prior fast-error class, not the four-second timeout. Two readiness checks had unfinished R2 reads at roughly two seconds; the profile request reached its five-second journal-read deadline. Generic provider errors and unfinished spans still do not establish internal provider cause or the historical database-guard timeout cause.

**New finding:** retained synthetic-session evidence disproves read-only waiting as a sufficient remedy for the two observed fast publication failures. The November 29 01:38 session still returned authorized at December 1 23:57 (553 retained authorized observations); the November 30 11:27 session still returned authorized at December 1 23:58 (298 observations). This establishes continuing access after failed logout, not after acknowledged successful logout. No unknown mutation was replayed.

A complete reconciliation-history audit found 20 unresolved sessions with prior access, seven `retention_expired_unconfirmed` outcomes and zero later rejections among sessions with observed continuing access in the reviewed groups. There were 8,630 routine rejection records, 8,613 continuing-access records and 13 read failures; these are observations, not unique failed sessions. The longest retained span of continuing access approached seven days. Expiration removes local evidence; it does not revoke the server session. The audit contains only the monitor's synthetic identities and does not infer a real-member incident.

Added `scripts/review-session-reconciliation.ts`, an offline aggregate diagnostic that preserves prior history, distinguishes rejection, continuing access, read failure and evidence expiry, and excludes future outcomes from the cutoff. It outputs no session identifiers, cookies or response bodies. Tests prevent read failures/expiry being counted as revocation and prevent future rejection from rewriting historical evidence. **36 targeted tests and the external-monitor typecheck passed.** This improves the missing investigation diagnostic; it is not a production storage remediation.

## Remaining work and deployment boundary

The next storage change needs bounded private classification of publication failure and reconciliation outcome before selecting a safe recovery protocol. Simply raising the timeout or waiting for a late denial cannot fix the observed fast failures. Negative reconciliation alone does not prove an unknown write cannot commit later, so no blind write retry or SQL cleanup is justified. Preserve existing late-write, conflict, rollback and privacy tests. The outstanding synthetic sessions remain in existing reconciliation/retention handling; this review did not replay their logout.

Historical telemetry per-poll failure reasons and router/WAN evidence remain unavailable. Trace ingestion was current: 11,109 last-day records, 31 error records, 1,440 truncated records. Rolling 49-hour aggregate logout p99 rose from 964 to 1,331 ms and login p99 from 472 to 538 ms; journal-read retries rose from 17 to 22. Sampling, rolling-window offsets and overlapping route groups prevent treating these as exact interval totals. No trace is not proof a request never arrived.

Current provider inventory matched the canonical deployment record, including the separately recorded seasonal release; that release's review already documented the November 30 logout trace. No production/API/Worker/monitor configuration, timeout or alert threshold was changed by this review. Full/native release gates remain required for any future runtime change. Continuous monitoring and agent-first response remain active. Existing #8/#55 remain open; the worse failure count and independent coverage gap are reliability debt, not an all-clear.
