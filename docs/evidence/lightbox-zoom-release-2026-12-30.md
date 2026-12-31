# Lightbox zoom and Safari overscroll release — December 30, 2026

## Reviewed source and scope

[PR #275](https://github.com/porchday/porchday/pull/275) merged as `58ccfabc76ed654e2c012ebefc51b8b14ec71cdd`; its tree matches reviewed source `39369728c6a547248b60b28a3703a53b625a85d0`. [PR #276](https://github.com/porchday/porchday/pull/276) merged as `d2c162020439975c75f3d061492c1b19b1bef331`; its tree matches final released source `20773f6f1cecdcbb15094fef6a42aa8fc0d5a91a`.

Photos and videos can zoom into the full lightbox area beneath overlaid toolbar/caption controls. Pan bounds follow the enlarged media and reclamp after rotation or reset. Zoomed video playback controls remain at screen size; resetting restores native controls without replacing the video element. Arrow keys page media at any zoom except when native video/input controls own the key. Horizontal trackpad wheel bursts page once at fitted zoom and pan when zoomed; Ctrl-wheel still zooms.

The shared visual-viewport tracker clamps transient negative and excessive positive offsets to valid layout bounds. This addresses bottom navigation moving inward during Safari elastic overscroll while preserving legitimate keyboard/chrome viewport changes. There are no API, schema or encryption changes relative to the previous deployed source `2f95b56f0435d75450e80b83c502b756bc945341`.

## Automated evidence

- 35 local Chromium/WebKit gallery, lightbox-layout and mobile-viewport tests passed, plus web typecheck/build.
- The photo-viewer smoke passed at 320, 390 and 1200 pixels. Actual local-app checks covered encrypted video playback, seeking, zoom/pan, same-node rotation, keyboard/swipe navigation, boundaries, Escape and focus return.
- The overscroll regression reproduced a 90-pixel upward dock shift from a negative viewport offset before the fix and passed afterward. Excessive positive offsets and valid keyboard/chrome offsets are covered separately.
- Retained-asset checks passed for forward and rollback clients.
- Final-source full [push CI](https://github.com/porchday/porchday/actions/runs/52864835058) and [PR CI](https://github.com/porchday/porchday/actions/runs/52864842013) passed, along with secret scanning and focused browser checks.
- Exact-source [iOS simulator CI, attempt 3](https://github.com/porchday/porchday/actions/runs/52864834889/attempts/3) and [macOS build/tests, attempt 3](https://github.com/porchday/porchday/actions/runs/52864834947/attempts/3) passed before production activation. Both native WebShellRoot clients use the shared implementation. This records source/build availability, not signed distribution.
- PR #275 also passed its own exact-source full [push CI, attempt 2](https://github.com/porchday/porchday/actions/runs/52864823007/attempts/2), [PR CI](https://github.com/porchday/porchday/actions/runs/52864829948), [iOS](https://github.com/porchday/porchday/actions/runs/52864823104) and [macOS](https://github.com/porchday/porchday/actions/runs/52864822975) before merge.

## Hosted release

Maintained tooling `e3df86c2c56f034d3561a8ca10f332dcb6870456` enforces exact-source native parity and stable candidate-document verification. Existing immutable assets remain available for old clients and rollback.

Staging rollback preparation `0351f20b-6809-471d-9eb4-1de73bea8c04` passed 22 continuity samples. Candidate `c1907b1c-41d6-459b-ac54-80a91b155cfd` passed 21. Both had zero failures, passed browser checks and verified zero remaining synthetic-account rows. Hosted media-bundle hashes and login/join routes matched the candidate, and a separate stable-document check observed five consecutive matching documents.

Production rollback preparation `8a075d07-407c-42a6-99cb-3b47c002c58c` passed browser acceptance and 23 continuity samples with zero failures. It preserved the prior UI while retaining the candidate assets. Cleanup reconciliation is documented below.

Production candidate `f4172e6f-67c6-4848-8839-e135c69aaf98` is live. Activation passed 24 authenticated continuity samples with zero failures and two post-command samples. Browser acceptance passed; all owned synthetic-account rows were removed and verified. Three served media bundles match the reviewed candidate hashes, and login/join routes passed. The maintained deployment receipt and canonical provider state identify the same active candidate.

## Failures retained and follow-up

1. Earlier source full CI run `52862766975` failed an old pan-smoke assertion that expected movement on an axis where the enlarged image still fit. The smoke now checks each enlarged-axis bound; the final-source smoke passed. The failed run remains evidence rather than being relabeled successful.
2. PR #275 full push run `52864823007`, attempt 1, failed a composer-identity assertion in `check-photo-calendar.mjs`. A local uninstrumented check reproduced it once; an instrumented run and subsequent unchanged checks passed. Final-source push and PR CI also passed this assertion unchanged. The cause remains unconfirmed in [#200](https://github.com/porchday/porchday/issues/200#issuecomment-8238845747); no timeout or assertion was weakened.
3. Final-source iOS/macOS attempts 1 and 2 failed before executing steps because GitHub could not allocate hosted runners. Attempt 3 passed on both platforms. The capacity failures remain recorded separately from successful builds.
4. The production rollback-preparation wrapper reported a `TypeError` after successful activation/browser verification, during synthetic-account cleanup. Its error did not identify an underlying cause. Ownership checks confirmed only the expected fixture rows and no remaining sessions. Cleanup resumed under the same cleanup lease after verifying the completed activation receipt and unchanged provider/canonical state. A bounded transaction removed only the owned fixtures, verified zero remaining rows and released the lease. No activation was replayed. [#3](https://github.com/porchday/porchday/issues/3#issuecomment-8239743552) tracks maintained cleanup resumption and better sanitized error-stage diagnostics.
5. The existing local test account reached its device limit; returning-browser tests reused its existing device identifier with ordinary sign-in. No session token or private key was injected. Fixture isolation remains tracked in [#228](https://github.com/porchday/porchday/issues/228#issuecomment-8238243765).

## Verification limits

Hosted browser checks cover old-tab assets, fresh unauthenticated rendering and exact candidate bundles; authenticated continuity is separate API sampling. Local actual-app checks exercise encrypted media interaction. These are not physical iPhone Safari, installed-native, hardware-trackpad or real-member-video acceptance.

Keep [#177](https://github.com/porchday/porchday/issues/177) and [#181](https://github.com/porchday/porchday/issues/181) open with `needs verification` for iPhone 16 Safari pull-down/rotation and physical interaction confirmation. No native binary was distributed. No monthly availability guarantee is inferred from bounded continuity samples.
