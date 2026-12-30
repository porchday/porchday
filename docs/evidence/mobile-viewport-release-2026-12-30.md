# Mobile viewport follow-up, December 30, 2026

The owner reported on iPhone 16 Safari that the bottom navigation scrolled upward/floated and that the lightbox did not fill the visible screen. Ordinary local resize/scroll tests did not reproduce the physical-device behavior. The candidate addresses two implementation gaps: fixed surfaces used layout viewport dimensions, and viewer scroll locking only set body overflow.

The shared viewport tracker follows visible viewport resize/scroll events for the mobile dock and both fullscreen gallery types. A shared fixed-body scroll lock preserves the feed position through nested viewers and restores it only after the last viewer closes. Safe-area padding and photo/video navigation remain in place.

Source: `2f95b56f0435d75450e80b83c502b756bc945341`, PR [#273](https://github.com/porchday/porchday/pull/273).

## Validation

29 targeted Chromium/WebKit tests passed on macOS and in a one-CPU Linux container. These include independent visible viewport height/offset changes, nested viewer dismissal and feed scroll restoration. Actual local app encrypted playback, mixed navigation, rotation, focus return, and dock positioning after closing the viewer passed in Chromium/WebKit. Retained-asset forward and rollback browser checks passed.

The first candidate PR run (`e71009d`, run 52848191215) timed out on the pre-existing WebKit image/caption geometry poll. This also occurred during the earlier landscape release. Isolated and repeated Linux runs passed. The test now explicitly waits for the current original to load, allows a bounded five-second rendering interval, and reports aspect, caption alignment/gap and fit checks separately without relaxing their geometry requirements. Final-source push and PR test suites passed. The prior timeout's exact cause remains unconfirmed.

Exact-source web [52850531653](https://github.com/porchday/porchday/actions/runs/52850531653), PR [52850538116](https://github.com/porchday/porchday/actions/runs/52850538116), iOS [52850531568](https://github.com/porchday/porchday/actions/runs/52850531568), and macOS [52850531667](https://github.com/porchday/porchday/actions/runs/52850531667) all passed.

## Deployment

| Stage | Version | Continuity |
| --- | --- | --- |
| Staging rollback preparation (reconciled) | `41d75f98-6c1b-4a98-a942-af5c050d5b2c` | 25 samples; 0 failures (23 original + 2 reconciliation) |
| Staging candidate | `99afd854-dc30-4642-a123-0f391f013317` | 29 samples; 0 failures |
| Production rollback preparation | `0183503e-69f7-4d81-abd4-4733f64c6da6` | 23 samples; 0 failures |
| Production candidate (accepted fresh attempt) | `51f651ab-51cc-4537-9cef-0e8d55338cbc` | 23 samples; 0 failures |

The maintained activation CLI used pinned tooling `e3df86c2c56f034d3561a8ca10f332dcb6870456`, including exact-source native-parity enforcement and stable-document verification. Hosted media bundles, login/join routes, retained assets and authenticated continuity were verified. Owned temporary accounts were removed and the release lock released. Backend/schema were unchanged; no native binary was distributed.

## Preserved operational failures

The first staging rollback preparation rejected evidence file permissions (0644). The files were corrected to 0600 and preparation was repeated before any activation.

The rollback-build activation reached a complete journal and a passing durable browser report, with 23 healthy original continuity samples, but its outer observer reported `FRONTEND_OBSERVATION_UNVERIFIED` and a redacted command diagnostic before writing a finalization receipt. The exact exception remains unconfirmed. The maintained finalization path completed without another deployment; two new continuity samples, canonical/provider checks, and owned-fixture cleanup passed. Reconciliation explicitly records the observation gap. Original failure evidence is retained privately. See [#3 follow-up](https://github.com/porchday/porchday/issues/3#issuecomment-8236837956).

The subsequent candidate staging activation passed normally with 29 samples and no failures.

The first production candidate activation rolled back at the public-asset gate before the hosted-browser gate. In all three rounds, `app-shell.html` returned the baseline hash, while the other assets passed. Rollback verification initially observed candidate HTML for `index.html`, then passed its second round. The authenticated journey and all 54 continuously observed session samples passed; canonical/provider rollback and owned-fixture cleanup were verified. Two subsequent continuity samples and five baseline page reads passed. This demonstrates old/new HTML interleaving during rollout; its infrastructure cause remains unconfirmed. [Failure tracking](https://github.com/porchday/porchday/issues/3#issuecomment-8237091304). A retained correction clarifies that the cleanup template's browser flag did not mean hosted-browser acceptance ran.

The fresh production attempt used unchanged source and verification gates. Its first asset round, hosted-browser gate and 23 continuity samples passed. The final hosted bundle and login/join checks passed, canonical versions match the accepted deployments, no owned fixture rows remain, and the release lock is absent.

## Device acceptance

Physical iPhone 16 Safari confirmation is still pending in [#177](https://github.com/porchday/porchday/issues/177) and [#181](https://github.com/porchday/porchday/issues/181). Refresh the page, scroll with Safari controls expanded/collapsed, open media from a scrolled feed, rotate, navigate photos/videos, and close. Confirm that the dock stays at the visible bottom, the viewer fills the visible screen, and the feed returns to its original position. Do not treat browser emulation or the native build as a completed physical-device check.
