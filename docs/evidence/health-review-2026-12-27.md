# Reliability review — December 27, 2026

Interval: December 26 00:18:44.464 through December 28 00:20:19.723 UTC. Covers the complete unreviewed interval, slightly more than 48 hours. Private evidence: `artifacts/private/health-review-20261227`.

| Measure | Previous | This interval |
| --- | ---: | ---: |
| Journeys | 8,639 | 8,643 |
| Failed journeys | 19 | 22 |
| Actual failed checks | 49 | 80 |
| Skipped dependencies | 24 | 56 |
| New #52 / #53 notices | 2 / 0 | 0 / 0 |

No Mac observation gap exceeded 45 seconds. Failures increased, so this is not an all-clear. All 80 failed checks stopped before an HTTP response: 75 in TLS, five in TCP; 73 transport/response failures and seven request deadlines. Three failed logout attempts have unknown outcomes. No access after acknowledged successful logout was observed. Historical reconciliation retains 18 unresolved prior-access groups (previously 17) and two evidence expirations; expiration is not revocation. No ambiguous mutation was replayed.

## Concrete diagnostic correction

The offline transport report filtered exclusively on TLS phase, omitting a TCP-only failed journey and five failed checks from this interval. `review-transport-cadence.ts` now includes pre-HTTP DNS, TCP and TLS failures, reports counts by phase and timestamped episode details, and counts independent-status correlation only when that endpoint also failed before HTTP. Completed HTTP responses and skipped dependencies remain separate. Episode observed spans explicitly are not outage durations; healthy intervening samples remain in the original history.

Historical replay changes the report from 21 to 22 failed journeys and from 143 to 153 completed connector-timeout attempts. The corrected output accounts for all 80 actual failed checks. This is an offline investigation correction, not a change to the monitor, request budgets, alert decisions or SLO history.

Thirty-six focused tests pass, including TCP-only and mixed-phase failures, completed-HTTP exclusion, skipped dependencies, gaps, duplicate observations, sustained outage/security policy and reviewed notification behavior. Strict focused TypeScript checking, formatting and diff checks pass. No forward production release occurred, so native release gates were not invoked or claimed. The installed source remains `f7f76a0aa174e12c5024517a428098744019ac23`.

## Transport findings and missing evidence

Seventeen episodes include ten with status-endpoint co-failure. Of 153 completed connector-timeout attempts, 87 completed TCP within 500ms, 34 consumed at least 1.5s of the shared two-second TCP/TLS budget, seven fell between those bands and 25 lack TCP timing. Seven unfinished/other attempts remain separate. Late TCP affected 31 checks across seven journeys, including six status checks. The phase is the recorded terminal phase; per-attempt timings preserve earlier attempts and must not be interpreted as the final socket's timing.

On December 27 20:13:47.858–20:14:46.213 UTC, three journeys contained 15 failures (ten TLS, five TCP), including the status endpoint. Two more journeys at 20:22:07.907–20:22:27.907 contained ten TLS failures. These observed spans are not proof of uninterrupted application downtime. Across all 22 failed journeys, maximum timer delay was 2–73ms and wall-clock difference within ±1ms. Multi-second monitor callback stalls are not supported by these measurements.

A private read of retained Mac kernel/configd/network-service logs for 20:10–20:25 UTC contained 31,214 records, with no explicit link-down, disconnect, deauthentication, roaming, DHCP, timeout or retransmission event matching the inspected terms. Absence of those log messages does not rule out link, router, WAN or provider trouble. Logs retain private network identifiers and are not published. Next evidence needed: router/WAN link and loss counters at the exact burst times, or a bounded independent-path observation during a recurrence. No router telemetry/access is available in the reviewed repository evidence. No speculative timeout, IP-family, routing or network-setting change was made. Previous fixed-period hypotheses remain unproven.

## Backend failures retained separately

The 49-hour aggregate query reports zero sign-out server errors in 8,834 requests, with p99 882ms (previously 1,115ms). It also reports four session-denial cleanup retries and one cleanup journal failure. Historical trace retrieval across the full interval finds five untruncated queue error records:

- Four session-denial cleanup retries captured R2 reads still pending; one also had a completed 1,163ms read. Invocation durations ranged from 2,312 to 4,253ms.
- December 26 07:07:03.748 UTC: cleanup work completed in 2,456ms, then checkpoint took 5,205ms and returned `JOURNAL_IO_DEADLINE`, with journal/R2 PUT pending. Total invocation duration was 8,441ms. Related codes were journal completion failure and cleanup retry. The linked-trace query returned only this record; no later write-outcome proof was retained there.

These are real backend retries, not Mac transport failures. Pending spans do not prove a write failed or never committed. Current healthy checks do not establish the historical write outcome. No observed application-check failure coincided with these records, but that does not exclude unobserved impact. Historical database guard, pre-transaction auth query and unknown-denial investigations remain open under #55.

Last-day trace health reports 9,695 records, zero error records and 1,439 truncated records; the five historical errors above occurred earlier in the interval. One initial trace-errors query failed and a read-only retry succeeded. Sampling, truncation and retention limit conclusions; zero last-day error traces is not zero full-interval backend errors.

## Agent-first and coverage audit

Provider inventory matched the canonical deployment; installed monitor hash/source matched the canonical Mac record. The daemon was running, production/staging inboxes fresh and responder-ready, with no active incident or pending notice. All seven retained confirmed incident records are unchanged from the previous review, including exact-turn identities and validated matching dispositions. The previously verified exact-turn acknowledgments remain historical evidence; no new model turn was needed or claimed. No new confirmed detection, aggregate incident signal, backup failure signal, overdue fallback or #52/#53 notification was found. A single retained inbox-history change was an empty receiver snapshot following the already documented monitor restart. Quiet ordinary connection failures remain retained in measurement history. Existing regression coverage verifies that sustained service/security and responder-fallback paths are not silenced.

Ten GitHub backup runs succeeded. The maximum adjacent gap remained 7.00 hours and the trailing gap was about 3.5 minutes. Latest run [52193714353](https://github.com/porchday/porchday/actions/runs/52193714353) recorded healthy journeys, available execution history and no open incident. There was no failure handoff to verify this interval; existing handoff receipts remain historical evidence. Successful jobs do not establish adequate independent scheduling coverage. Human receipt and sustained monthly 99.99% acceptance remain unverified.

Keep #8/#55 open. Remaining work is causal network-path evidence, reliable independent backup execution, bounded pre-transaction auth queries and safe resolution of unknown storage/denial outcomes. No runtime deployment, alert-threshold relaxation, notification drill or new recurring inference was introduced.
