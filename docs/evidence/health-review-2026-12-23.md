# Reliability review — December 23, 2026

Interval: December 22 00:21:04.901 through December 24 00:21:09.766 UTC. Full unreviewed interval and at least 48 hours retained. Private evidence: `artifacts/private/health-review-20261223`.

| Measure | Previous | This interval |
| --- | ---: | ---: |
| Journeys | 8,661 | 8,639 |
| Failed journeys | 21 | 21 |
| Actual failed checks | 62 | 67 |
| Skipped dependencies | 40 | 36 |
| New #52 / #53 notifications | 0 / 0 | 0 / 0 |

No observation gaps over 45 seconds. Actual failures increased; the interval is not an all-clear. Fifty-three transport/response failures, eight deadlines and six failed HTTP outcomes are retained. Fifty-nine failures ended in TLS and eight after connection establishment. Failed logout outcomes: three continuing authorizations, three unknowns. No access after acknowledged successful logout was observed. Historical reconciliation retains 15 unresolved prior-access groups and six evidence expirations; expiration is not revocation.

## Transport investigation and diagnostic change

Sixteen connection-failure episodes included nine status-service co-failures. Of 112 completed connector-timeout attempts, 75 completed TCP within 500ms, 21 consumed at least 1.5s of the shared 2s TCP/TLS budget, six fell between those bands and ten had no TCP completion timing. Six unfinished attempts remain separate. Late TCP affects 16 checks in four journeys, including three status checks. Median spacing was 176.94 minutes, with only one comparable interval within two minutes of the median; a fixed periodic cause is not established.

Previous evidence lacked process scheduling measurements, preventing attribution of callback delay versus network waiting. PR #255 adds numeric request-local monotonic elapsed time, wall-clock difference, maximum timer-callback delay and sample count. The 100ms sampler runs only during a probe and is cleared on every exit. It does not change HTTP budgets, retries, alert thresholds, privacy enforcement or ambiguous-write handling, and collects no payloads or peer addresses. Delayed scheduling is not itself proof of CPU pressure or sleep; low delay does not rule out network failure. Historical observations remain valid without the new optional field.

## New application latency evidence

Exact-parent correlation retained all five failed post-connection requests. Three logout 503s: two fast denial-publication errors (R2 PUT 224 ms and 131 ms), and one four-second publication deadline with the PUT still pending. Continued authorization after these failed logouts remains recorded; no write is replayed.

A timed-out anonymous-session request later returned 200 after 28,277 ms. Its journal guard completed in 84 ms; the database-backed rate-limit phase took 28,058 ms, including 28,053 ms in db.auth.query. The exact deployed source confirms this is the auth_rate_limits UPSERT, before the operation transaction. The deployed auth handler runs this rate-limit update before its later transaction-local timeout settings. Next focused API work should bound this pre-transaction query and session reads while preserving fail-closed rate limiting and unknown-write semantics. This localizes a new latency source outside the journal; origin lock/pool/provider cause is not established. A second failed client check later returned 401 after 6,183 ms, with 6,048 ms in auth_session and 6,045 ms in its database query. The server's later rejection does not make the original five-second client check successful or establish when revocation became effective. These retained traces are untruncated; shared-journey records were joined by exact monitor/edge/backend parent IDs.

Rolling 49-hour sign-out metrics: three server errors in 8,816 requests, p99 874ms. Trace health: 10,176 last-day records, three errors and 1,440 truncated records. Sampling, revisions and background-span lifetimes limit aggregate inference. No monthly 99.99% SLO claim is made. Historical guard/CONNECTION_CLOSED/58000 causes remain open even without recurrence in this interval's failed-request traces.

Eight GitHub backup executions succeeded, but maximum adjacent scheduling gap remained 7.47 hours and trailing gap 3.64 hours. Latest run: https://github.com/porchday/porchday/actions/runs/51433621049. This remains inadequate independent coverage, not an application outage.

## Agent-first audit

Before release, installed source 416b430 and its exact bundle hash matched the canonical Mac record. Daemon active, production/staging inboxes fresh, empty and responder-ready; provider inventory matched canonical. No new confirmed detection, invalid/missing confirmed disposition or queued notice. All six retained confirmed incidents have validated matching-incident notify results; six owner-notified identities remain retained; one closed, previously notified identity also remains on the quiet list to suppress repeat recovery notices. Prior exact-turn acknowledgments remain historical evidence. This review did not dispatch new model investigations or notification drills. Human inbox receipt remains unverified.

## Validation and release

64 focused tests passed, covering clock jumps, delayed callbacks, final unsampled gaps, numeric/privacy-safe output, transport fault injection, sustained/security alert policy and investigation collection. Workspace typecheck and the maintained external-monitor TypeScript configuration passed. An initial standalone NodeNext typecheck used the wrong module-resolution settings and rejected existing extensionless imports; the maintained Bundler configuration passed without changing those imports. Native audit records operator-only scope; shared implementation and physical-device/distribution follow-up status are preserved.

Hosted staging and production readiness passed with valid scheduling fields and no account mutation or second monitor. Underlying transport/database/storage causes are not claimed resolved.

The exact-source iOS first attempt never ran tests: GitHub cancelled the job after failing to acquire a hosted runner and annotated macOS ARM capacity constraints. Failure annotations are retained privately. The unchanged source was retried once; this is an infrastructure retry, not a waived test. Full CI and macOS passed on attempt 1. iOS attempt 2 passed the required simulator tests and launch evidence. No failed test was waived.


## Verified production installation

[PR #255](https://github.com/porchday/porchday/pull/255) merged. Installed source `77a85d971235e15ea0204d459ce1243e8c4f16f2`, bundle SHA-256 `e37d5302be6500dcee1f88c508e0869a09114d329f50120f41e0d67a93f03fa4`. Maintained `verifyReleaseCi` and `verifyProductionNativeParity` verified exact-source receipts before installation; CI workflow hashes were compared with the prior reviewed policy.

- Full CI [51472534248](https://github.com/porchday/porchday/actions/runs/51472534248), attempt 1; secret scan [51472534247](https://github.com/porchday/porchday/actions/runs/51472534247), attempt 1.
- iOS [51472534052, attempt 2](https://github.com/porchday/porchday/actions/runs/51472534052/attempts/2); macOS [51472534124](https://github.com/porchday/porchday/actions/runs/51472534124), attempt 1.

Guarded installation used the shared SQLite/directory release lock, checked the merged PR head and exact bundle/configuration hashes, preserved session/incident history and a rollback bundle, gracefully stopped the prior daemon, and atomically installed the candidate. Restart: December 24 01:07:21.977 UTC. The old-to-new observation gap was 20.270 seconds. No configuration, application Worker, provider deployment, security policy or alert threshold changed.

Nine post-install journeys (81 checks) passed over 159.961 seconds, including login, protected reads, logout/revocation and readiness. All post-install observations in the window passed; no earlier post-install failure was excluded. New scheduling fields were verified in every journey, with maximum observed timer delay 13ms. Actual daemon PID/bundle matched; both receiver inboxes remained fresh and responder-ready, with no pending notices. The canonical operator-Mac source was updated under the release lock after verification; all provider/application fields were preserved. No signed native binary distribution or physical-device acceptance is claimed.

Scheduling evidence begins with the new bundle at 01:07:22 UTC and cannot retroactively explain this review interval's failures. Next review should correlate these fields with new transport failures, and pursue bounded pre-transaction rate-limit/session queries with origin wait/pool evidence. Root causes remain open; this release supplies the previously missing process-timing evidence rather than claiming an availability repair.
