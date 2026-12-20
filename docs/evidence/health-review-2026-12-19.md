# Reliability review — December 19, 2026

Reviewed December 18 00:13:29.802 through December 20 00:13:29.802 UTC. The previous cutoff was December 18 00:17:25.015; the small overlap ensures a full 48-hour comparison. Private evidence: `artifacts/private/health-review-20261219`. No observation gaps over 45 seconds were found.

The interval improved from 87 to 22 failed journeys among 8,639 journeys, but is not an all-clear. There were 49 actual failed checks (8 HTTP outcomes, 7 deadlines, 34 transport/response failures) and 32 skipped dependencies. Thirty-seven failures ended in TLS and two in TCP; transport phase alone does not establish infrastructure cause. Two failed logouts were followed by continuing authorization, and two had unknown outcomes. No access after acknowledged successful logout was observed. Historical reconciliation still retains 14 unresolved groups with prior access and two evidence expirations in this interval; expiry does not prove revocation.

## Agent-first notification verification

The installed Mac monitor is running with source `416b4306779c9272597ab143d3c98c53b40c2568`, bundle SHA-256 `14d817b7ee8d6f206d9e9c3d8652fa63ddd366148650562fbe82f54d6f4ab730`. Its independent historical review collection fix remains active. Audit of all confirmed incident records found no missing disposition; outbox was empty, with no new confirmed detection and no new #52/#53 notifications. Production and staging receiver inboxes were fresh, empty and responder-ready. Read-only provider inventory matched the canonical deployment record.

Ordinary confirmed alerts wait for an evidence-backed responder disposition. Non-incidents and verified recoveries stay quiet. Notify/blocked dispositions reach the owner; recovery notices only follow owner-notified incidents. A successful logout followed by continued access escalates immediately. An investigation without a verified disposition after 15 minutes escalates explicitly as an investigation failure, not established application downtime. This bounded fallback prevents a broken responder from silently suppressing all alerts. Twenty-nine review/history/dispatch regression tests passed during this review. No new runtime change or threshold relaxation was made.

## New causal evidence and unresolved work

A December 18 17:01:47 session-authorization failure records a database read failing with `CONNECTION_CLOSED` after 349 ms, followed by a second read failing with code `58000` after 3 ms. Total request time was 1,422 ms. This is a fast database failure after an attempted read retry, not the five-second deadline. The retained traces do not establish the provider's internal cause or whether a replacement connection reached the origin. The existing retry policy retries the connection error, then stops on the unclassified second code. Broadening that policy without provider evidence is not justified.

A separate readiness request spent 8,366 ms in its database query before `CONNECTION_CLOSED` (9,447 ms request). Three authorization failures retain the previously reproduced five-second database guard plus one-second teardown. Another request reached the five-second journal object-read deadline. Two logout503s show respectively a fast object publication error and a four-second pending publication deadline. These are real failed operations, not merely notification noise. Do not replay uncertain mutations or treat a later healthy check as repair.

Next targeted investigation remains provider/pool connection-lifecycle evidence for the closed-connection/58000 sequence, finite safe storage error classification, and monotonic Mac transport/scheduling measurements. Existing generic errors, trace truncation and absence of origin-side connection evidence prevent an exact infrastructure root-cause claim. These remain open in #55.

Rolling 49-hour sign-out aggregates reported two server errors in 8,825 requests, p99 1,142 ms. Trace ingestion was current, with 11,353 records in the last day, eight errors and 1,440 truncated records. These windows and sampling limitations are not a monthly 99.99% SLO proof.

Eleven scheduled GitHub backup runs succeeded. Maximum adjacent gap was 6.68 hours; trailing gap was 1.03 hours. This improves the previous interval but remains inadequate independent scheduling coverage. Latest run: https://github.com/porchday/porchday/actions/runs/50552191768. Direct human email-inbox receipt is still unverified.

No application or monitor deployment was performed. This review verifies the existing notification remediation, records more specific database evidence and preserves unresolved causes; it does not claim those causes are fixed.
