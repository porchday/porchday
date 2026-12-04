# Reliability review — December 3, 2026

Full review: December 2 00:01:50.333 through December 4 00:01:50.333 UTC, including a 25-second overlap before the previous cutoff. Private evidence: `artifacts/private/health-review-20261203`. No missing Mac observation interval exceeded 45 seconds. This is not an all-clear.

## Comparison and incident delivery

| Measure | Previous review | This review |
| --- | ---: | ---: |
| Journeys | 8,639 | 8,640 |
| Failed journeys | 22 | 17 |
| Actual failed checks | 55 | 47 |
| Skipped dependent checks | 28 | 24 |
| HTTP 503 checks | 4 | 3 |
| New #52/#53 notifications | 0 | 0 |

There were 38 transport/response failures, six deadlines and three HTTP failures. Connection evidence ended at TLS for 43 failed checks and at an established connection for four. These stages do not establish the network/provider cause. Installed-policy replay found no confirmed detection; no new incident records or overdue reviews were present. No access after acknowledged successful logout was observed.

The Mac daemon was running with the verified PR #247 bundle; both aggregate receiver heartbeats were fresh and responder-ready, with empty inboxes and no pending notifications. The prior repaired incident retained its valid exact-turn disposition. Existing policy and dispatch tests retain sustained-outage, immediate security and responder-fallback escalation. No new confirmed incident needed an exact-turn request in this interval.

Only two GitHub backup runs occurred; both succeeded but were **25.89 hours apart**, worse than the prior 17.15-hour maximum. The latest job explicitly retained `coverageGap: true`. It recorded healthy journeys at December 3 17:51:50 and 17:52:10 UTC, shortly after the Mac's isolated 17:51:46 journey failed. Those samples do not prove continuous coverage or erase the Mac failure. Independent backup scheduling remains unreliable despite continuous Mac observations.

## New logout outcome distinction

Exact traces correlate all three 503 journeys. Readiness failed after roughly two seconds with a pending R2 read. Feed authorization likewise reached its approximately two-second read bound. Logout took 4,511 ms at the API and reached the four-second denial-publication deadline with the PUT still pending.

Unlike the earlier fast publication errors, the latter journey's subsequent same-session revocation check returned **401**, in 2,638 ms, after logout returned 503. This confirms rejection at that check; it does not establish whether a late storage acknowledgement, persisted denial or another authorization condition caused it. The failed logout remains a failed check. The trace cannot establish the provider's internal cause or retrospectively turn the response into success.

Extended the offline interval report with three outcomes for attempted failed logout: rejection at the subsequent check, still authorized, and unconfirmed. Skipped logout is excluded. Actual result: **one subsequent rejection, zero explicit continuing-access responses, five unconfirmed outcomes**. This prevents the earlier fast-failure/continuing-access finding from being incorrectly applied to every timeout. The regression preserves original failure counts, excludes skipped dependencies and does not reclassify access after failed logout as access after acknowledged logout. **60 targeted tests and external-monitor typecheck passed.** No requests, mutations or alert-policy changes are performed by this diagnostic.

Historical synthetic reconciliation still reports 17 unresolved groups with prior access and eight evidence expirations without confirmed revocation. The lower outstanding count is not proof of repair: retention expiry is not server-side revocation. There were zero later rejections among groups with observed continuing access. These are synthetic sessions, not evidence about real-member sessions.

## Blockers and next actions

The missing evidence is the provider outcome behind generic `OPERATION_FAILED` and writes still pending when the retained trace ended. Historical raw Worker logs are disabled in the checked configuration; current traces cannot recover that information. A safe next runtime change needs bounded fixed-code publication/reconciliation diagnostics, retaining late completion separately from the already-returned response. No raw provider messages, object keys, tokens or session identifiers should enter telemetry. The historical database-guard cause, old telemetry per-poll failures and Mac router/WAN causes remain unproven. Blind mutation replay, longer timeouts alone and weakened security/alert thresholds are not justified by this interval.

Two initial read-only forensic trace queries failed; retries succeeded for all requested IDs. These collection failures are retained separately and are not additional application outages. Last-day trace ingestion was current: 11,015 records, eight error records, 1,440 truncated records. Rolling 49-hour aggregates showed logout p99 1,073 ms (previous 1,331), login p99 478 ms (previous 538), and nine journal-read retries (previous 22). Sampling, overlapping route groups and rolling-window offsets limit exact comparisons.

Provider inventory matched the canonical deployment record. No API/frontend/Worker/monitor runtime, timeout, alert threshold or privacy behavior changed. This review delivered an offline diagnostic and new causal evidence, not a production storage fix. Full exact-source/native/staging/continuity gates remain required before a forward runtime release. Continuous monitoring and agent-first response remain active. Existing #8/#55 stay open with storage, transport and independent-coverage debt.
