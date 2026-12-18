# Reliability review — December 17, 2026

Interval: December 16 00:13:19.747 through December 18 00:17:25.015 UTC. Private evidence: `artifacts/private/health-review-20261217`.

| Measure | Prior interval | This interval |
| --- | ---: | ---: |
| Mac journeys | 8,645 | 8,649 |
| Failed journeys | 17 | 87 |
| Actual failures | 46 | 135 |
| Skipped dependencies | 36 | 60 |
| Confirmed incidents | 0 | 1 |
| New #52 / #53 messages | 0 / 0 | 1 / 0 |

The interval worsened and is not an all-clear. Forty-seven check deadlines, 69 transport/response failures and 19 failed HTTP-level outcomes remain retained. One 63.156-second observation gap followed a 57.113-second journey. Recorded request starts and durations exceeded the intended 35-second journey cap. These fields use wall-clock time; they cannot by themselves distinguish clock adjustment, delayed process scheduling or transport teardown. No powerd events were retained in a bounded two-minute extraction; that does not establish why the monitor process ran late. Thirty-eight failed checks ended in DNS, 34 TLS and 63 after connection establishment. Nine TLS episodes retained a drifting 262.36-minute median interval; a regular fixed schedule is not established.

## Confirmed notification defect

The confirmed readiness incident at December 16 17:09:16 requested investigation. Its exact acknowledged turn completed at 17:17:59 with a valid `notify` disposition and evidence, before the 17:24:16 review deadline. A later single-probe failure at 17:13:16 had already replaced the dispatcher's current incident with an unconfirmed watcher. The dispatcher no longer polled the completed historical turn, and its previous-review recovery hook only ran before a later dispatch. The outbox therefore emitted a misleading responder-timeout fallback at 17:24:43.

The responder did investigate: storage PUT journal deadlines had delayed cleanup, producing `cleanup_stale` readiness failures; later logout publication failed and left sessions authorized. It verified nine subsequent full journeys over 160 seconds and explicitly retained unresolved storage causes. The completed disposition warranted owner attention. This fix corrects result collection and the explanation; it does not claim the underlying warning was unnecessary.

PR #254 adds independent collection of acknowledged historical investigation turns. It validates exact incident/turn identities, bounds metadata pages and work per poll, rotates pending records, skips the current dispatcher record and rechecks fresh lifecycle fields before saving. It only reads existing tasks; it cannot start/resume/replay a turn. The existing durable outbox retains notification deduplication and security/fallback behavior.

## Remaining application and coverage findings

Five logout503 traces: three fast denial-publication PUT errors and two four-second publication deadlines with PUT pending. One legacy session503 reached the five-second journal R2-read deadline. Three readiness503s correlate with cleanup freshness failure. The logout409 trace had no retained records and remains unclassified. Nine failed logout attempts were followed by continuing access; one other outcome was unconfirmed. No access after acknowledged successful logout was observed. Historical reconciliation retains 13 unresolved prior-access groups and nine evidence expirations without confirmed rejection. Expiry is not revocation; no ambiguous mutation was replayed.

The original readiness investigation's retained job traces attribute cleanup delay to journal-write failures; provider-internal cause remains unknown. Historical database guard failures, generic storage errors, local scheduling/network failures and missing traces remain #55 debt. Broad threshold relaxation is not justified by these findings. Next diagnostics need finite allowlisted database/storage outcome codes and monotonic request/event-loop timing; current generic errors and wall-clock measurements cannot establish provider cause or explain the monitor gap.

Seven scheduled GitHub backup executions succeeded, but maximum adjacent gap was 9.84 hours and trailing gap 1.60 hours. This is improved from the preceding 20.06-hour gap but still inadequate independent scheduling. Current production/staging receiver inboxes were fresh, empty and responder-ready. One confirmed detection had a completed exact-turn disposition; its missing durable collection is the defect addressed here. No other confirmed pending investigation was found. #53 had no new messages. Direct email-inbox receipt remains unverified.

Read-only provider inventory matched the canonical record. Trace ingestion was current (11,315 last-day records, 24 errors, 1,441 truncated records). Rolling 49-hour sign-out aggregate had five errors in 8,820 requests, p99 1,124 ms. Rolling boundaries, sampling, truncation and unknown provider outcomes limit conclusions. These metrics are not a monthly SLO proof.

## Release verification

[PR #254](https://github.com/porchday/porchday/pull/254) is merged. Installed source: `416b4306779c9272597ab143d3c98c53b40c2568`; production Mac bundle SHA-256: `14d817b7ee8d6f206d9e9c3d8652fa63ddd366148650562fbe82f54d6f4ab730`.

38 targeted history/review/dispatch/policy/CLI tests, workspace typecheck and external-monitor TypeScript checks passed. A private copy of the real incident state collected the exact completed turn without changing the current watcher or sending a notification. Hosted staging and production readiness passed. Native parity audit records operator-only scope; iOS simulator and macOS build/contracts passed on the exact source. No new signed native binary or physical-device acceptance is claimed.

The required push full CI initially failed an unchanged Share-composer mounting browser assertion. The parallel pull-request run and a local reproduction run passed. The failed job was rerun on the unchanged source; attempt 2 passed the complete suite, including that check. The first failure is retained in private evidence and remains unexplained; it was not waived, altered or hidden. Maintained `verifyReleaseCi` and `verifyProductionNativeParity` verified the final receipts before installation:

- Full CI [50191423497, attempt 2](https://github.com/porchday/porchday/actions/runs/50191423497/attempts/2); secret scan [50191423699](https://github.com/porchday/porchday/actions/runs/50191423699).
- iOS [50191423581](https://github.com/porchday/porchday/actions/runs/50191423581); macOS [50191423676](https://github.com/porchday/porchday/actions/runs/50191423676).

Installation used the existing deployment lease/lock, graceful daemon stop, exact bundle/configuration hashes, merged-source check and preserved incident/session history. Restart at December 18 00:44:39 UTC. Old-to-new observation gap: 20.425 seconds. Nine subsequent complete journeys (81 checks) passed over 159.912 seconds, including real login, authorized reads, logout/revocation and readiness. Production/staging inboxes remained fresh and responder-ready; actual PID and installed bundle matched the release receipt.

The newly installed collector automatically persisted the missing `notify` disposition, clearing no failure history and retaining the already-notified incident identity. Notification outbox stayed empty; GitHub readback showed no new #52 comment after installation. The prior fallback remains historical evidence. This proves collection and deduplication for the reproduced case, not human inbox receipt or permanent service health.

The canonical record's operator-Mac subsection still pointed to an October bundle and ten-second journey budget. After live verification, it was updated under the deployment lock to the actual installed source/hash, current 35-second configured journey budget and evidence. The old record is retained privately. Provider/application deployment fields remain byte-equivalent as data; no Cloudflare Worker, application bundle, credential, alert threshold or revocation policy changed.

Runtime remediation delivered: historical investigation receipt collection. Unresolved application/provider/network causes, independent backup scheduling, the monitor timing gap and the initial browser-check failure remain explicit reliability debt. The review cutoff is saved only after remote issue/evidence verification.
