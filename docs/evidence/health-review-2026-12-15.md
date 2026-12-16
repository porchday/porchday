# Reliability review — December 15, 2026

Full unreviewed interval: December 14 00:11:14.892 through December 16 00:13:19.747 UTC. Private evidence: `artifacts/private/health-review-20261215`. This review does not declare recovery to be resolution.

| Measure | Previous interval | This interval |
| --- | ---: | ---: |
| Mac journeys | 8,665 | 8,645 |
| Failed journeys | 17 | 17 |
| Actual failed checks | 45 | 46 |
| Skipped dependencies | 40 | 36 |
| Confirmed detections / new #52 or #53 notifications | 0 | 0 |

No observation gaps exceeded 45 seconds. Failures comprise 40 transport/response failures, four deadlines and two HTTP 503s. Recorded connection stages: 40 TLS, five ready, one DNS. No HTTP logout error or access after acknowledged logout was observed; one transport-failed logout outcome remains unconfirmed. Historical reconciliation retains 14 prior-access groups unresolved and five evidence expirations without confirmed rejection. No new rejection was observed among prior-access groups. A lower retained group count does not prove revocation; expiry is not success.

## New database-guard evidence and reproduction

One exact-parent-correlated 503 trace now isolates the historical database-guard failure class: journal R2 completed in 79 ms; the database status query remained outstanding when its guard failed at 5,000 ms. Connection close began then and took 1,000 ms; the database query failed during close at 6,000 ms and the API response was sent at 6,000 ms. The code calls `sql.end({timeout:1})` in the read-guard finally block. This explains the response's extra second without treating it as an unbounded guard or a storage-read stall.

Added a regression to `apps/api/test/journal-http-lifetime.test.ts` using the real guard middleware, fake time and a pending synthetic database query. It reproduces rejection at five seconds, awaited teardown at six seconds, a 503 response, exactly one query and no handler execution or later retry. The initial isolated Hono harness returned its default 500; the harness was corrected to match the production app's explicit 503 error mapping and assert `JOURNAL_IO_DEADLINE`. This was a test-harness issue, not a newly discovered production response bug. The corrected 17-test file passes; the other nine focused files passed unchanged (78 unique tests total). Workspace typecheck passed.

The other 503 was a fast authorization-status database query failure (query 1 ms; API 188 ms), again only `OPERATION_FAILED`. No SQLSTATE, normalized driver classification or database/provider event establishes either underlying cause. These failures do not justify raising the guard deadline or bypassing authorization. The concrete next runtime diagnostic is a finite allowlisted database error classification and correlation with the actual database service, preserving query/connection-string privacy and all release gates. The reproduction is delivered; a runtime remedy is not.

Three requested traces for checks that reached a ready connection but timed out had no retained records. Empty results are explicit trace coverage limits, not proof the application never received them. The rolling metrics also contain database-read failures, but only exact-parent traces support per-request attribution.

## Transport investigation advanced, prior prediction limited

This interval contains 11 TLS episodes, seven also affecting status-service checks. Episode timing drifted: median spacing is 258.15 minutes and none of ten intervals is within two minutes of that median. The prior near-250-minute recurrence remains a historical observation, not a dependable prediction for scheduling a capture. A trigger at the actual transport failure is more appropriate than waiting for a predicted clock time.

Read-only host inspection found one active Tailscale network extension. Its current status reports Running, no exit node, no health messages and self online; the default route uses physical interface `en8`. These observations do not establish historical routing or implicate Tailscale. No VPN, proxy, resolver, interface or TLS settings were changed.

A private 60-second macOS network-log extraction covers the latest TLS episode. It contains 1,265 events, including 32 from the actual monitor PID, but its path details are privacy-redacted. The two Tailscale trust-evaluation events and 20 Wi-Fi/configd events occur later than the failed checks; they are not evidence of causation. The missing evidence remains the TLS handshake/packet fate for the failing monitor connection plus an independent observer. No speculative host-network change or timeout relaxation was made.

## Agent-first audit and independent coverage

No new incident records, confirmed detections, active confirmed investigations lacking dispositions, queued notifications or overdue fallbacks were present. Production/staging receiver inboxes were fresh, enabled, empty and responder-ready; backup handoffs were empty. No new exact-turn acknowledgment required validation. Existing historical dispositions remain retained; targeted tests covered quiet reviews, sustained failures, fallback delivery, deduplication and immediate security escalation. No paid inference drill or notification drill was started.

Mac monitoring remained running with installed PR #253 bundle SHA-256 `0f13bd9987d1f0474df3671746474e18224bfc79d44a270f2ffd2070657a628c`. Three scheduled GitHub backup runs succeeded, but maximum adjacent gap worsened to 20.06 hours (prior 15.62); trailing gap was 2.00 hours. The latest run reports healthy checks, no open incident and available execution history. Backup scheduling remains a coverage defect requiring reliable independent execution, not more checks on the same Mac. No direct operator email-inbox inspection was performed.

Read-only Cloudflare inventory matched the canonical deployment snapshot with zero provider writes. Trace health: 11,093 retained last-day records, nine error records and 1,440 truncated records; ingestion current. Rolling 49-hour sign-out aggregate: zero server errors in 8,804 requests, p99 1,010 ms. Rolling windows, sampling, truncation and empty targeted traces limit conclusions; none establishes an interval all-clear.

No runtime deployment occurred. Only a regression reproduction and review evidence changed; full/native production gates were not run or claimed for a release. No alert thresholds, mutation retries, durable revocation, privacy controls or monitoring state were changed. The durable cutoff advances after commit/push and verified issue readback. Open database/network/provider causes and backup coverage remain reliability debt under #55/#8.
