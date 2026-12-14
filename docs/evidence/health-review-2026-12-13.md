# Reliability review — December 13, 2026

Full unreviewed interval: December 12 00:02:40.035 through December 14 00:11:14.892 UTC (48 hours plus 8 minutes 35 seconds). Private evidence: `artifacts/private/health-review-20261213`. Recovery is not resolution.

| Measure | Prior latest 48h | This interval |
| --- | ---: | ---: |
| Mac journeys | 8,639 | 8,665 |
| Failed journeys | 14 | 17 |
| Actual failed checks | 39 | 45 |
| Skipped dependencies | 32 | 40 |
| Confirmed detections / new #52 or #53 messages | 0 | 0 |

No Mac observation gap exceeded 45 seconds. There were 33 transport/response failures, four deadlines and eight failed HTTP-level outcomes. Of those HTTP outcomes, six were 503s and two were status-service freshness failures despite HTTP 200. No failed HTTP logout or access after acknowledged logout was observed; four transport-failed logout outcomes were unconfirmed. Reconciliation retains 18 historical unresolved prior-access groups, five evidence expirations without confirmed rejection, and no new rejection among groups with prior access. Expiration is not revocation.

## New progress on the dominant failure: recurrence

Twelve failed journeys contain 37 failed TLS-stage checks. TCP connected successfully before TLS stalled; both attempted addresses were IPv4. Added the offline `scripts/review-transport-cadence.ts` diagnostic and tests to group nearby failures, retain raw failure counts, measure recurrence, and exclude intervals crossing observation gaps. It makes no network calls or runtime/alert changes.

Applied to the current installed monitor's history, December 6 00:24:05 through this cutoff: 43 TLS episodes across 45 failed journeys, with no coverage gaps. Median episode spacing was 249.95 minutes; 30 of 42 intervals were within two minutes of that median. Twenty-two episodes also failed the separate status-service check. This is new evidence for investigating a recurring shared-path disruption, not proof of a particular Mac, router, ISP or Cloudflare fault. The broader December history independently showed a similar cadence, but spans older monitor versions and is retained only as supporting private evidence.

A bounded read-only macOS unified-log extraction covers the latest TLS episode (December 13 23:19 UTC). It retained 1,564 network-process events, no configd events, and 96 mDNSResponder SYN retransmit events starting about 30 seconds after the failed journey began. Those later connections are not proven to be the monitor's connections and must not be labeled its cause. Raw OS logs remain private. No resolver, interface, IPv6, TLS validation or timeout setting changed.

The precise missing evidence is the fate of TLS handshake packets on the monitor's own connections during recurrence, paired with a genuinely independent observation. Next action: collect bounded connection metadata at a predicted recurrence (roughly 250-minute cadence, not a guaranteed schedule) and compare the host-side event timing with an independent probe. Do not switch address families or extend timeouts based solely on this pattern. This diagnostic advances timing/targeting of that investigation; it does not repair the path.

## Application failures: different from the previous interval

All three relevant trace IDs were obtained after read-only query retries; exact parent links identify six API failures:

- Four concurrent requests failed during a storage-read retry episode. Each recorded four errored journal R2 GET attempts and `journal_io_exhausted`; total guard durations were 7,533–7,854 ms. Individual GET attempts failed in 67–103 ms. The maintained implementation uses a five-second per-attempt deadline plus a shared retry budget and 1/2/4-second backoff; a roughly eight-second total is not evidence that a single five-second attempt timer failed. Provider error details remain generic.
- One login failed a database query, reported only as `OPERATION_FAILED`; the 272 ms API trace does not establish the database's internal cause.
- One feed request failed its session-denial read after about two seconds with R2 GET pending at capture. This is authorization-path storage latency, not evidence that access should be allowed from cache.

The two HTTP-200 status freshness failures recovered before confirmed detection. Their retained check records lack the exact status-body reason, so this review does not invent one. Historical database guard timeouts, generic provider errors, and that freshness diagnostic gap remain #55 debt.

## Agent-first path, coverage and deployment

No new incident records or confirmed detections, active confirmed investigations without dispositions, pending notifications, or overdue fallbacks were present. Production/staging inboxes were empty, fresh, enabled and responder-ready; neither had a pending backup handoff. Therefore no new exact-turn acknowledgment required verification. Historical findings remain retained. The current daemon is running with the PR #253 bundle SHA-256 `0f13bd9987d1f0474df3671746474e18224bfc79d44a270f2ffd2070657a628c`.

53 targeted cadence/correlation/interval/reconciliation/transport/dispatch/review-policy tests passed, including sustained failure detection, quiet dispositions and security/fallback escalation; workspace typecheck passed. No inference or notification drill was started. GitHub #52/#53 had no new messages. Email inbox delivery was not directly inspected and is not claimed verified.

Three scheduled GitHub backup executions succeeded. Maximum adjacent gap was 15.62 hours, versus 17.21 in the preceding full review; trailing gap was 7.58 hours. Latest log reports healthy checks, no incident and available execution history. Independent scheduled coverage remains inadequate; successful runs do not repair missing executions. Reliable independent scheduling remains the concrete dependency.

Read-only provider inventory matched the canonical deployment snapshot, with zero provider writes. Trace ingestion was current: 11,297 last-day records, 25 error records, 1,453 truncated traces. Rolling 49-hour metrics show zero sign-out server errors in 8,803 requests and p99 1,049 ms. Rolling windows differ from exact review bounds; sampling, truncation and missing outcome details limit inference.

No runtime changes or production deployment occurred. Offline diagnostic implementation and evidence are committed; native/full release gates were not run or claimed for a runtime release. Thresholds, privacy enforcement, ambiguous-write handling and continuous recovery remain unchanged. Durable cutoff advances only after remote evidence and issue readback verification.
