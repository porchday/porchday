# Reliability review — December 31, 2026

Interval: December 30 00:17:01.882 through January 1 00:18:31.656 UTC. Covers the full unreviewed interval and more than 48 hours. December and January observation files were combined across month rollover. Private evidence: `artifacts/private/health-review-20261231`.

| Measure | Previous | This interval |
| --- | ---: | ---: |
| Journeys | 8,639 | 8,644 |
| Failed journeys | 24 | 24 |
| Actual failed checks | 96 | 82 |
| Skipped dependencies | 60 | 48 |
| New #52 / #53 notices | 3 / 0 | 0 / 0 |

No Mac observation gap exceeded 45 seconds. Failures decreased but the number of failed journeys did not; this is not an all-clear. Seventy-five failures stopped during TCP/TLS setup (18 TCP, 57 TLS). Seven followed connection establishment: three client deadlines, one logout 503 and three continued authorizations after failed logout attempts. There were 71 transport/response failures, seven deadlines and four failed HTTP outcomes in total. Failed logout outcomes include three subsequent authorizations and three unknowns. No access after acknowledged successful logout was observed. Historical reconciliation retains 18 unresolved prior-access groups and four evidence expirations; expiration is not revocation.

## New exact-request latency evidence

The December 31 03:22:42 login reached the edge promptly, but its exact `http.backend` span lasted **65,899ms**, eventually recording HTTP 200. The client had already timed out after 10,005ms. No matching API trace was retained, so origin database, auth processing and service-binding delay cannot be distinguished. This is not evidence that a 66-second login is acceptable or that the client received a session. No login was replayed to recover an unknown mutation outcome.

The December 31 08:27:03 profile request also timed out after ten seconds, but its exact edge/API records show only **127ms / 81ms** of response processing and HTTP 401. Its recorded edge start was 08:27:22.173, later than the same journey's recorded logout and revocation starts at 08:27:14.677 and 08:27:15.617, although the client initiated profile first. Delayed arrival or forwarding is a new investigative lead. Cross-host clocks, buffering and the precise network component remain unverified; the later server response does not turn the client failure into success. Other fast requests sharing this trace ID are not evidence about this failed request.

The offline trace tool now correlates client deadlines by exact monitor-span → edge-parent → backend-span → API-parent identity, without requiring the unavailable client HTTP status. It reports observed server status, edge/backend/API timing, missing or ambiguous records and truncation. It distinguishes an unavailable trace file from a retrieved trace lacking the matching request. Existing HTTP-503 classification remains unchanged. Missing timing stays null; no mutation replay or provider-cause inference is introduced.

Thirty-four focused regressions and strict TypeScript checking pass. New cases cover a slow edge with missing API trace, unrelated fast requests in the same journey, later 401 responses, latest revisions, duplicate parents, truncation and absent/invalid timing. Existing sustained/security and reviewed-notification checks also pass. The new tool was run against this interval's retained evidence. Only offline investigation code, tests and evidence changed; no production runtime release or native release gate is claimed.

## Storage failures and deployment context

The December 30 03:17 minute contains a correlated storage-failure cluster: cleanup checkpoint PUT pending at its 5,339ms deadline, the monitor logout denial PUT pending at four seconds, a session-denial cleanup retry with PUT pending, and a separate protected-readiness 503 with R2 GET pending. These are distinct requests with evidence of both read and write waiting; they are not attributable to the Mac connection path merely because transport failures also recur. The specific storage/provider cause and ambiguous outcomes remain unresolved. No mutation was replayed or privacy guard weakened.

Full-interval error traces retain four session-denial cleanup retries and one checkpoint failure. The remaining error-marked records are mostly 404 responses; error traces are not synonymous with server outages. Last-day trace health: 10,844 records, 32 marked error and 1,443 truncated records. Full-interval retrieval returned 106 error records, below its 200-record cap. Sampling and absent API records remain explicit coverage limits.

The 49-hour aggregate reports one sign-out server error in 8,883 requests, p99 995ms (previously 1,014ms), and one protected-readiness server error. Exact-parent correlation verifies the logout 503; the post-connection revocation deadline has no matching retained trace. Four other deadlines stopped before HTTP and were not queried as backend requests; the offline report labels those trace files unavailable.

Recent signup, media, Safari dock and inline-sign-in releases were reconciled with the current roadmap and evidence. The slow login's edge version `c0e7d11c-942a-4383-bb15-cad229ca120e` matches the documented Safari-dock release; this temporal association does not establish a regression. Current production API source is `16bce2bd088125f018cdb49af61db395183bd8a9`; staging retains its separate runtime source `a5572a2337ebefc900865334d8454e2b7fae2968`. Provider inventory matches canonical. No unrelated main changes were deployed by this review.

A separate staging profile timeout during PR #278 activation is recorded in #55 and [inline sign-in release evidence](inline-signin-release-2026-12-30.md). The maintained controller rolled back, verified baseline and later accepted a fresh candidate. That staging failure is additional evidence, not part of the production Mac counts above; no failed gate was waived by this review.

## Network, responder and coverage audit

Twenty connection-failure episodes span 21 journeys; 11 also affected the status endpoint. Of 146 completed connector-timeout attempts, 54 completed TCP within 500ms, 41 consumed at least 1.5s of the two-second combined budget, 13 fell between those bands and 38 lack TCP timing. Four unfinished/other attempts remain separate. Maximum timer delay across failed journeys was 1–88ms; wall-clock difference stayed within ±1ms. Large callback stalls remain unsupported; router/WAN or coincident independent-path evidence is still needed.

All nine confirmed incident records and their validated dispositions are unchanged from the prior exact-turn audit. No new confirmed detection, receiver incident transition, backup failure signal, overdue fallback or owner notice was found. Prior exact-turn acknowledgments remain evidence; no new model investigation was launched or claimed. The production/staging receiver histories show no incident transitions. Regression tests retain benign/recovered suppression, reviewed-action delivery and security/fallback paths; no live notification drill was sent.

The Mac daemon and both receivers remain active, fresh and responder-ready, with no pending incident/notice. Installed monitor source/hash match `f7f76a0aa174e12c5024517a428098744019ac23`; monitor Worker source remains `8d1fc536bb096de24db4b3564f10ccd3c17941ac`. Shared release locks are clear.

Eight GitHub backup executions succeeded. Maximum adjacent gap improved from 10.48 to **7.53 hours**, with a 0.705-hour trailing gap, still inadequate independent coverage. Latest run [53056384630](https://github.com/porchday/porchday/actions/runs/53056384630) reports healthy journeys and no open incident. No failure handoff needed verification this interval. Human receipt and monthly 99.99% acceptance remain unverified.

Keep #8/#55 open. Next causal evidence is the missing API-side timing for the 65.9-second backend wait and network/forwarding timing for delayed profile arrival. Storage outcomes, bounded auth-query work, telemetry poll diagnostics/persistence witness and independent backup scheduling remain unresolved. No alert threshold was relaxed and no runtime remediation is claimed.
