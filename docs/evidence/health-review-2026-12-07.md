# Reliability review — December 7, 2026

Full unreviewed interval: December 6 00:02:25.343 through December 8 00:07:00.410 UTC (48 hours plus 4 minutes 35 seconds). Private evidence: `artifacts/private/health-review-20261207`. Recovery is not resolution.

| Measure | Previous review | This review |
| --- | ---: | ---: |
| Mac journeys | 8,640 | 8,653 |
| Failed journeys | 37 | 13 |
| Actual failed checks | 59 | 40 |
| Skipped dependent checks | 20 | 32 |
| HTTP 503 checks | 23 | 1 |
| Confirmed detections | 4 | 0 |
| New #52 messages | 8 | 0 |
| New #53 messages | 0 | 0 |

No Mac observation gap exceeded 45 seconds. Thirty-five failures were transport/response errors, three deadlines, and two HTTP outcomes (logout 503 followed by still-authorized revocation 200). No access after acknowledged successful logout was observed. A healthy last check does not erase these failures.

## Investigation progress: transport path

The dominant remaining failure source is pre-HTTP: 33 failed checks recorded successful TCP connection establishment before TLS stalled; five ended during DNS lookup with EAI_AGAIN. Across attempts, 63 connection timeouts were retained. Six failed journeys also failed the status-service check. This identifies a shared observation path/stage, not proof of a Mac, router, WAN or Cloudflare root cause.

A bounded read-only address-family experiment used three IPv4 and three IPv6 anonymous GETs to the same public endpoint. All IPv4 requests returned 200 in 337–353 ms, with TLS established in 27–36 ms. All IPv6 requests failed to connect immediately. No network settings, DNS, credentials or production configuration changed. This rules out switching this monitor to IPv6 as an immediate tested remedy; the successful IPv4 samples do not explain intermittent historical stalls.

The exact missing evidence remains contemporaneous resolver/network/provider information during a failure. Do not infer that current fast samples repair the problem, pin an address, bypass TLS verification or lengthen thresholds to hide it. A next network investigation needs bounded connection-only evidence at recurrence, correlated with the existing check timestamp/trace; no HTTP mutation replay is justified.

## Storage and cleanup

The lone logout 503 at December 7 18:19 UTC correlates to edge/API traces: API 485 ms, denial publication 187 ms, R2 PUT error after 110 ms followed by a 77 ms negative reconciliation read. The old session still authorized in the following check. This repeats the fast-error class, not the four-second deadline. Provider cause remains hidden behind a generic error; negative reconciliation does not prove an unknown write cannot commit later. One initial causal query failed; its read-only retry succeeded. No mutation was replayed.

No completed readiness response reported cleanup freshness failure. All 8,584 completed readiness responses after the prior installation carried the new diagnostic fields. This confirms collection is working, not that the prior queue delay is permanently fixed. Rolling aggregates retained four denial-cleanup retries and one journal-read retry. Historical reconciliation has 16 unresolved prior-access groups, five evidence expirations without confirmed revocation and no later rejection among continuing-access groups. Expiry is not server-side revocation.

The next storage diagnostic still needs bounded publication/reconciliation outcome classification, without recording provider messages, object keys, session IDs or secrets. Current data cannot establish the provider's internal write outcome, historical database-guard cause, or earlier missing telemetry-poll reasons. These remain explicit #55 blockers, not an all-clear.

## Agent-first and coverage audit

No new incident records, confirmed detections, pending reviews or overdue fallbacks were present. Current production/staging inboxes were empty, fresh and responder-ready. The daemon was running; installed bundle SHA-256 matched PR #253 (`0f13bd9987d1f0474df3671746474e18224bfc79d44a270f2ffd2070657a628c`). There was no new confirmed incident requiring an exact-turn acknowledgment. Prior completed investigations remain retained, including the historical ID-mismatch evidence.

Thirty-five policy/dispatch/review/transport tests passed, covering quiet dispositions, sustained failures, immediate security escalation, fallback delivery and the repaired ID handoff. No inference task or notification drill was started. No new #52/#53 comments appeared.

Five scheduled GitHub backup runs succeeded, plus the prior release's one-time verification run. Maximum adjacent scheduled-run gap was 9.42 hours; the last scheduled run was already 12.02 hours old at cutoff. The latest successful run log was retained and inspected. This remains a substantial independent coverage gap despite uninterrupted Mac collection.

Provider inventory matched the canonical record. Trace ingestion was current (10,420 last-day records, six error records, 1,440 truncated records). Rolling 49-hour logout p99 was 960 ms, with one error in 8,814 sign-out requests. Sampling, overlapping route groups, rolling-window offsets and truncated traces limit exact inference; missing traces cannot prove a request never reached the service.

No runtime changes or production deployment were made. The review advances transport diagnosis by ruling out an unverified address-family workaround, verifies the last diagnostic release against real observations, and preserves unresolved storage/network/coverage debt. Timeout, alert, privacy and revocation policies are unchanged; continuous monitoring and agent-first response remain active.
