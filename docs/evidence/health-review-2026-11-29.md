# Reliability review — November 29, 2026

Cutoff: November 30 00:06:11.027 UTC. Reviewed the entire unreviewed interval from November 27 23:58:36.013 UTC (48 hours, 7 minutes, 35 seconds). Private evidence: `artifacts/private/health-review-20261129`. This is not an all-clear or proof of the monthly availability objective.

## Interval and alert comparison

| Evidence | Previous review | This review |
| --- | ---: | ---: |
| Mac journeys | 8,639 | 8,662 |
| Failed journeys | 18 | 18 |
| Actual failed checks | 50 | 41 |
| Skipped dependent checks | 20 | 24 |
| HTTP 503 checks | 5 | 1 |
| New #52 notifications | 2 | 0 |
| New #53 notifications | 0 | 0 |
| Mac observation gaps over 45 seconds | 0 | 0 |

The 41 failures comprise 32 transport/response errors, seven deadlines and two HTTP outcomes: one logout 503 and its subsequent still-authorized revocation check. No access-after-acknowledged-logout violation was observed. Connection evidence ended at TLS for 35 failures, DNS for two and established connections for four. These identify the stage, not the router/WAN/provider cause. A healthy last observation does not erase these failures.

Historical replay through the installed actionable policy produced no confirmed detection in this interval. No new incident records, outstanding reviews, pending notifications or aggregate receiver incidents were present. Both staging and production receiver heartbeats were fresh and responder-ready; the Mac daemon was running. The previously repaired investigation retained its exact-turn `notify` decision without an invalid-readback error. The installed bundle hash still matched PR #247. Fault tests retain escalation for sustained outages and access after acknowledged logout. No live page or synthetic incident was created for this review.

Seven GitHub backup jobs succeeded, but adjacent runs were as far as 9.09 hours apart. The latest job's retained log confirms successful journeys and no open incident; successful jobs do not fill this independent coverage gap. Mac coverage remained continuous. No new confirmed detection required an exact-turn dispatch; quiet records and carry-in investigation were audited separately from replay.

## New causal finding and reproducible progress

The November 29 01:38:08 UTC journey correlates to retained edge/API traces. Logout returned 503 in 473 ms at the edge, 422 ms at the API. The denial publication failed in **126 ms**: R2 PUT returned an error after **57 ms**, then its reconciliation GET completed after **69 ms** without confirming the immutable record. The initial authorization and journal guard had passed. This is a fast unsuccessful/unknown publication, **not exhaustion of the four-second deadline**. The record's absence at that read does not prove the unknown write could never commit later.

A new fault-injection regression reproduces this 57 ms write-error/69 ms negative-read sequence, verifies the failure completes without waiting four seconds, and confirms no SQL cleanup, success acknowledgement or mutation replay occurs. Raising timeout thresholds cannot remedy this observed sequence. The generic provider error does not distinguish rejection from lost acknowledgement; blindly retrying is not a justified fix. Next implementation must retain a bounded private classification of publication/reconciliation outcomes and evaluate read-only reconciliation of late completion against the existing late-write, conflict and security tests. Provider-side cause remains unknown; historical database-guard timeouts are not explained by this trace.

Added a reusable read-only `scripts/review-monitor-interval.ts` report to prevent repeated ad hoc counting and false all-clears. It separates actual failures from skipped checks, reports connection phases and boundary/internal coverage gaps, rejects inconsistent/duplicate observations, and replays actionable detection without contacting services or changing state. It reports detections separately from notifications. Tests cover empty coverage, a healthy final observation after failures, sustained loss and immediate security escalation. All **55 targeted tests** and the external-monitor TypeScript check passed.

## Metrics, deployment and limitations

Cloudflare's overlapping 49-hour aggregate showed one sign-out error in 8,817 requests, logout p99 964 ms (previous 1,221 ms), login p99 472 ms (previous 444 ms), and 17 journal-read retries (previous 71). These rolling sampled metrics are offset from the fixed review interval; overlapping route groups must not be added as unique requests. One failed denial write is actionable reliability debt even when aggregate error counts are low.

Trace ingestion was current: 9,810 last-day records, 32 error records and 1,440 truncated traces. Error records are not unique failed requests. Exact logout traces were retained; other observations may have no retained trace. Historical per-poll telemetry reasons remain unavailable, so the older telemetry incident cannot be explained by current successful queries. Router/WAN evidence for the shared Mac transport stalls remains missing.

Provider inventory matched the canonical deployment record. No production/runtime code, timeout, alert threshold, privacy policy, Worker version or monitor bundle changed. The delivered changes are an offline diagnostic and regression evidence, not a production storage fix. Forward runtime deployment still requires exact-source full/native gates and hosted verification. Continuous monitoring and agent-first response remain active. Existing #8/#55 remain open.
