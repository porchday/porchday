# Reliability review — December 21, 2026

Interval: December 20 00:13:29.802 through December 22 00:21:04.901 UTC, covering the full unreviewed interval (48 hours and 7 minutes). Private evidence: `artifacts/private/health-review-20261221`. No observation gaps over 45 seconds. No missed-review interval or retention gap in the retained Mac observations.

| Measure | Previous review | This review |
| --- | ---: | ---: |
| Journeys | 8,639 | 8,661 |
| Failed journeys | 22 | 21 |
| Actual failed checks | 49 | 62 |
| Skipped dependencies | 32 | 40 |
| New #52 / #53 notifications | 0 / 0 | 0 / 0 |

The smaller failed-journey count is not an all-clear: actual failures increased. Seven deadlines, 46 transport/response failures and nine HTTP outcomes remain retained. Fifty failed checks ended in TLS and 12 after connection establishment. Failed logout outcomes: one subsequent rejection, two continuing authorizations and three unknowns. No access after acknowledged successful logout was observed. Historical reconciliation retains 14 unresolved groups with prior access and three evidence expirations during this interval; expiry is not proof of revocation.

## Concrete progress: distinguish slow TCP from a stalled TLS handshake

Extended the offline transport recurrence diagnostic with per-attempt TCP timing relative to the installed connector's shared TCP/TLS timeout. Installed source and local Undici implementation confirm that the two-second timer spans connection establishment until secureConnect. The previous final-phase label alone could not distinguish a fast TCP handshake followed by a stalled TLS handshake from a TCP connection that consumed almost all available time.

Replay finds 96 completed connector-timeout attempts: 83 completed TCP within the first quarter of the two-second budget, 12 consumed at least three quarters, and one fell between those bands. Four unfinished/aborted attempts remain separate. The late-TCP attempts affect seven checks across two journeys, including one status-service check. At December 21 02:04:28 UTC, both candidate TCP connections took roughly 1.95–1.98 seconds across five checks. At December 22 00:17:14 UTC, logout/revocation also recorded slow TCP completion. A final TLS phase therefore does not establish a TLS-specific problem or justify a blanket TLS timeout increase.

There were 13 connection-failure episodes; eight also affected the separate status service. Median episode separation was 258.23 minutes, but only two of 12 comparable intervals were within two minutes of the median. A fixed periodic cause remains unproven. Bounded unified-log extracts for network/power and Tailscale around the latest full episode retained zero events. Tailscale is present, but current resolved production routes use en8; neither fact establishes the route or cause during the failure.

Exact blocker: no synchronized packet/retransmission and process-scheduling evidence exists for these historical attempts. Next targeted diagnostic must capture those during a recurrence, alongside the retained connection timings, to distinguish local scheduling, local/WAN transport and remote handshake delay. Do not disable networking or enlarge thresholds on this evidence alone. The offline improvement is implemented and tested; the underlying transport cause remains open.

## Application traces and monitoring coverage

Exact monitor-span to edge/backend-parent correlation accounts for all seven HTTP503s: five database guard deadlines with the known five-second guard plus one-second connection teardown, and two journal object-read deadlines at five seconds. No recurrence of the previous CONNECTION_CLOSED/58000 sequence was retained in these failed-request traces. Its cause remains unresolved. Two ten-second logout timeouts and one five-second revocation timeout have no retained exact-request traces. Their server outcome cannot be inferred from the client timeout. No uncertain mutation was replayed.

Rolling 49-hour sign-out metrics: one recorded server error in 8,841 requests, p99 983 ms (previous p99 1,142 ms). This does not include all client failures. Trace health reported 10,584 last-day records, 17 errors and 1,440 truncated records. One trace-cleanup failure was retained. Sampling, truncation and absent request traces limit root-cause attribution; these metrics do not establish a 99.99% monthly SLO.

Nine scheduled GitHub backup executions succeeded, but maximum adjacent gap increased from 6.68 to 9.04 hours; trailing gap was 4.15 hours. Latest successful run: https://github.com/porchday/porchday/actions/runs/50888792193. Backup scheduling remains inadequate independent coverage, not an application outage.

## Investigation and release audit

Mac daemon PID and bundle hash verified; installed source remains `416b4306779c9272597ab143d3c98c53b40c2568`, SHA-256 `14d817b7ee8d6f206d9e9c3d8652fa63ddd366148650562fbe82f54d6f4ab730`. Provider inventory matched the canonical deployment. Production and staging receiver inboxes were fresh, empty and responder-ready. No new confirmed detection or missing investigation receipt was found. All six retained confirmed incidents have valid matching-incident notify dispositions; six owner-notified identities and one quiet identity remain retained. No pending notices or active incident. Prior exact-turn acknowledgments remain retained; no new turn was dispatched by this review. Direct human inbox receipt remains unverified.

56 focused tests passed across transport fault injection, interval/trace/timing diagnostics, sustained-failure/security alert policy, dispatch and review collection. TypeScript checking of the changed offline diagnostic and diff whitespace validation passed. New tests distinguish the real fast-TCP and late-TCP patterns, source-budget changes, missing/invalid timings, unfinished attempts and skipped dependencies. Thresholds, privacy enforcement, retry behavior and runtime source are unchanged.

No production deployment was performed: changes are an offline investigation tool, its regression tests and documentation. Native/release gates were not invoked or bypassed. Database/storage causes, missing traces, transport attribution and backup scheduling remain open in #55/#8. Durable cutoff advances only after remote evidence verification.
