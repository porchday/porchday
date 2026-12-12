# Reliability review — December 11, 2026

Reviewed December 8 00:07:00.410 through December 12 00:02:40.035 UTC, covering the full unreviewed interval. The December 9 conversation checked alert policy but did not advance the durable review cutoff; this review catches up almost four days. Private evidence: `artifacts/private/health-review-20261211`. No Mac observation gaps exceeded 45 seconds. This is not an all-clear.

| Measure | Previous ~48h | Latest 48h | Full unreviewed ~96h |
| --- | ---: | ---: | ---: |
| Journeys | 8,653 | 8,639 | 17,266 |
| Failed journeys | 13 | 14 | 41 |
| Actual failed checks | 40 | 39 | 102 |
| Skipped dependent checks | 32 | 32 | 60 |
| Logout 503 / subsequent access still accepted | 1 | 0 | 9 |
| Confirmed detections / new #52 or #53 messages | 0 | 0 | 0 |

There were no observed access violations after an acknowledged successful logout. Failed logout does not mean revocation succeeded: nine subsequent checks still authorized, four other failed logout outcomes were unconfirmed. Historical reconciliation retains 19 unresolved groups with prior access, ten evidence expirations without confirmed rejection, and no new rejection among prior-access groups. Retention expiry is not revocation.

## Concrete progress: request-level causal classification

Added `scripts/review-failed-traces.ts` and regression tests. Journey requests share a trace ID; the diagnostic now joins the exact monitor span to its edge request and then the API backend parent, selects the latest revision and reports missing/ambiguous/truncated evidence explicitly. It reads existing private files only, emits aggregate categories, and never retries a mutation or changes runtime policy.

All 16 observed HTTP 503 responses correlated through 15 retained trace IDs:

- Seven requests failed the five-second journal read guard with an R2 GET still pending, while their database branch completed successfully. This is direct evidence of storage-read stalls for these requests, not evidence resolving the older database guard incidents.
- Four logouts reached the four-second denial publication deadline with R2 PUT pending at capture. Their eventual write outcome remains unknown.
- Five logouts failed fast: publication took 156–227 ms, with R2 PUT error followed by reconciliation read. These cannot be fixed simply by extending the publication timeout. Provider error classification remains generic.

A December 11 journey also contains a successful neighboring request whose R2 journal read took 3,351 ms while its database branch took 19 ms. This demonstrates concurrent storage latency variation within the same journey; successful neighboring requests are not proof that failed requests were benign. The classifier distinguishes concurrent requests and pending versus errored operations, preventing that mistaken attribution in later reviews.

49 targeted review, reconciliation, transport, dispatch and alert-policy tests passed; workspace typecheck passed. Tests include exact-parent correlation, latest revisions, ambiguous/missing/truncated evidence, sustained outages, quiet dispositions, unavailable responder fallback and immediate revocation escalation. The diagnostic ran against the full retained interval and accounted for all 16 HTTP 503 checks.

## Remaining causes and next actions

The largest count remains transport: 67 transport/response failures and nine deadlines; 72 failed checks ended in TLS and one in TCP. Thirteen failed journeys also failed the independent status-service check. This points to the shared monitoring path but cannot distinguish Mac/router/WAN/provider failure. No DNS failure was recorded in this interval. The next transport diagnostic must collect bounded contemporaneous connection evidence at recurrence; current successful probes cannot establish the historical cause.

Storage remains application reliability debt under #55. The next runtime change should add bounded allowlisted provider/outcome classification at denial publication, preserving unknown-write semantics and carrying exact-source native/release gates. The seven read stalls supply concrete cases for testing a bounded read-only latency remedy; no authorization caching or ambiguous-write retry is justified. Historical database guard failures and earlier telemetry-poll causes remain unresolved. No alert thresholds were relaxed.

## Agent-first audit and coverage

No new incident records or confirmed detections were present, so no new exact-turn receipt required verification. No active confirmed investigation lacked a disposition. Production/staging inboxes were empty, fresh, enabled and responder-ready; no backup handoff was pending. Current outbox was empty. Historical completed dispositions remain retained. Policy tests verified quiet outcomes and deliverable reviewed/fallback/security escalations without generating a notification drill or new inference turn.

The continuous Mac daemon was running with installed PR #253 bundle SHA-256 `0f13bd9987d1f0474df3671746474e18224bfc79d44a270f2ffd2070657a628c`. Eight scheduled GitHub backup runs succeeded, but their maximum adjacent gap grew to 17.21 hours (prior 9.42); the trailing gap at cutoff was 2.95 hours. Latest backup log confirms healthy checks, no open incident and available execution history. Success does not make this an adequate five-minute backup. The concrete external dependency is unreliable scheduled execution; replacement scheduling needs validated independent hosting, not another monitor on the same failure path.

Provider inventory matched the canonical deployment snapshot with zero provider writes. Trace ingestion was current: 11,761 last-day records, 16 error records, 1,443 truncated records. The rolling 97-hour aggregate had nine sign-out errors in 17,456 requests and p99 1,072 ms (previous p99 960 ms). This rolling window extends beyond the exact review bounds; sampled aggregates, retention and truncation limit inference. All targeted 503 traces were available, but there is no claim of complete traffic or email inbox coverage.

No production deployment was made. Only offline investigation tooling and evidence changed; full/native release gates were not required or claimed for a runtime release. The continuous monitor, responder, privacy enforcement and revocation semantics remain unchanged. The review cutoff advances only after committed evidence and issue updates are verified remotely.
