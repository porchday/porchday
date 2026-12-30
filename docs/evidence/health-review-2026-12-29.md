# Reliability review — December 29, 2026

Interval: December 28 00:17:01.882 through December 30 00:17:01.882 UTC. Covers 48 hours and the full unreviewed interval, with a 3-minute 17.841-second overlap of the prior cutoff. Private evidence: `artifacts/private/health-review-20261229`.

| Measure | Previous | This interval |
| --- | ---: | ---: |
| Journeys | 8,643 | 8,639 |
| Failed journeys | 22 | 24 |
| Actual failed checks | 80 | 96 |
| Skipped dependencies | 56 | 60 |
| New #52 / #53 notices | 0 / 0 | 3 / 0 |

No Mac observation gap exceeded 45 seconds. Failures increased; this is not an all-clear. Ninety failed checks stopped during connection establishment (40 TCP, 50 TLS). Six stopped after connection establishment: three request deadlines, one logout 503 and two continued authorizations after failed logout attempts. Categories total 86 transport/response failures, seven deadlines and three failed HTTP outcomes. No access after acknowledged successful logout was observed. Failed logout outcomes: two subsequent authorizations, four unknowns. Historical reconciliation retains 16 prior-access groups and seven evidence expirations; the lower count does not establish successful revocation. No ambiguous mutation was replayed.

## Confirmed incidents and notification audit

Two new confirmed incidents have completed exact-turn investigations; both structured dispositions match their durable receipts. All nine retained confirmed identities have valid matching dispositions. No fallback or missing review was found. Staging receiver history contains the incident appearance and later clearing; production receiver history has no new signal transition.

- December 29 01:01:42.961: TCP failures affected application, status and receiver endpoints. The responder ran 01:03:47–01:07:30 UTC, verified nine later journeys and unchanged deployment, and returned `notify` with unresolved network cause. Stable recovery was recorded at 01:06:58.349. The installed coalescing fix sent one reviewed recovered/follow-up notice at 01:09:07, with no redundant recovery notice. A global member outage was not established.
- December 29 13:19:22.254: staging aggregate telemetry remained degraded while readiness and trace ingestion were healthy. The responder ran 13:19:45–13:20:56 and returned `notify` while telemetry recovery was unverified. The reviewed monitoring notice at 13:21:27 preceded stable recovery at 13:31:42.281; the recovery notice at 13:32:10 is therefore the intended active-incident behavior, not the already-recovered duplicate bug.

Both notifications described uncertainty; neither supplied a concrete owner action. This remains alert-policy follow-up under #8: distinguish ongoing investigation debt from information that warrants an immediate owner interruption, while retaining security and unavailable-responder escalation. No historical disposition was rewritten or notice replayed.

## New evidence and reproduction of the telemetry failure mode

The staging responder's contemporaneous Analytics Engine queries returned sparse export-health evidence, while D1 recorded trace ingestion every minute from 13:00 through 13:19. The monitor uses `max(timestamp)` and positive weighted `export_ok` count from a five-minute Analytics Engine window as a hard persistence-freshness condition. Original per-poll responses and failure reasons were not retained.

A corrected read-only historical query now returns 183 export-success samples across all 45 minute buckets from 12:50 through 13:34, with sample weights of one. This differs materially from the sparse results captured during investigation. It is stronger evidence of signal/query visibility trouble than a stopped trace store, but it cannot reconstruct what each original monitor poll saw or distinguish ingestion delay, adaptive query sampling and query failure. Initial historical-query attempts returned 422 due to DateTime/String comparison; explicit `toDateTime` bounds succeeded. Failed attempts are retained privately.

Cloudflare documents sampling at write and query time, varying sample weights, and no guarantee of retrieving an individual record or exact event sequence. Weighting counts does not reconstruct a missing latest timestamp. [Official Analytics Engine sampling documentation](https://developers.cloudflare.com/analytics/analytics-engine/sampling/).

Added two fault-characterization tests to the existing monitor suite:

1. Simulated successful persistence and fresh application heartbeats coexist with missing export-health samples; the current consumer still opens a telemetry incident after confirmation. This models a possible signal failure, not the provider's proven historical sampling algorithm.
2. Increasing weighted export counts cannot make a stale sampled maximum fresh; a genuinely recent sample passes.

This reproduces the design limitation without weakening the alarm. Next implementation must retain bounded fixed-code poll diagnostics (query error, no samples, stale export, export-loss breach) and validate a separate persistence witness before interpreting sample absence as a store outage. That witness must also detect real exporter loss and stale ingestion; neither disabling telemetry nor merely widening the freshness threshold is an acceptable repair. Exact original poll evidence is unavailable, so this review does not claim the incident's internal provider cause is known or a runtime fix is deployed.

Fifty-two focused tests pass, covering metrics, sustained/security alert behavior, reviewed coalescing and dispatch. The maintained monitor project typecheck passes. Initial standalone test-file checking exposed an existing zero-argument timeout mock's inferred tuple; annotating its fetch parameters fixed the fixture typing, and strict test-file checking plus the 52-test rerun passed. The tested metrics implementation is byte-identical to deployed staging monitor source `8d1fc536bb096de24db4b3564f10ccd3c17941ac`. Only tests and evidence changed; no runtime release or native release gate is claimed.

## Network and backend evidence

Fourteen pre-HTTP failure episodes span 21 journeys; nine also affected the status endpoint. Of 176 completed connector-timeout attempts, 58 completed TCP within 500ms, 20 consumed at least 1.5s of the combined two-second connection budget, four fell between those bands and 94 lack TCP timing. Four unfinished/other attempts remain separate. Timer delay across failed journeys was 2–80ms with wall-clock difference within ±1ms. Multi-second callback stalls remain unsupported. The confirmed responder localized the incident to the monitor connection path but not to a specific Mac/router/WAN/provider component. Router/WAN counters or an independent path observation during recurrence remain the missing evidence; no speculative routing or timeout change was made.

Exact-parent trace correlation identifies the December 28 logout 503 as a four-second denial-publication deadline with R2 PUT pending. Its subsequent session check authorized access. Three client deadlines have no retained trace, so their server-side causes remain unknown. The other continued authorization followed a transport-failed logout.

Full-interval trace retrieval retains five session-denial cleanup retries and one cleanup checkpoint failure. Four cleanup retries had pending R2 reads; one captured reads completing around two seconds but still recorded cleanup retry. The checkpoint completed work in 3,918ms, then spent 5,036ms in an errored checkpoint phase with a journal R2 read pending. This is distinct from the prior review's pending checkpoint write; generic error codes do not establish an identical cause. No missing completion or write outcome was inferred.

The 49-hour sign-out aggregate has one server error in 8,857 requests, p99 1,014ms (previously 882ms). Last-day trace health has 12,983 records, 43 marked error and 1,454 truncated records. Full-interval error retrieval contains 88 records: mostly 404/409 responses, six queue records, and edge/API records for the same logout 503. An error-marked trace is not necessarily a server outage; the 404/409 outcomes are not established as expected or defective by this review. Sampling, truncation and retention remain limitations. Historical database/auth-query and unknown-denial causes stay open under #55.

## Current operation and remaining coverage debt

Provider inventory matches canonical. Installed Mac source `f7f76a0aa174e12c5024517a428098744019ac23` and bundle hash match the canonical record; the daemon runs, production/staging receivers are fresh and responder-ready, and no incident or notice is pending. Shared release locks are clear. No production application or monitor runtime was changed.

Six GitHub backup executions succeeded, but maximum adjacent scheduling gap worsened from 7.00 to 10.48 hours, with a 1.93-hour trailing gap. Latest run [52626386722](https://github.com/porchday/porchday/actions/runs/52626386722) has healthy journeys and no open incident. No backup failure handoff was needed this interval. This remains inadequate independent coverage, not evidence of an application outage. Human inbox receipt and a monthly 99.99% SLO are not claimed.

Keep #8/#55 open. Tests and retained query evidence advance the telemetry investigation; the safe runtime remedy still requires a validated persistence witness and original-poll diagnostics. Network-path, storage outcome and independent backup scheduling work remain unresolved. Routine review completion alone does not warrant another owner notification.
