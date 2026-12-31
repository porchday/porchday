# Browser-owned Safari dock — December 30, 2026

## Report and change

The owner reported continued bottom-menu bounce during pull-to-refresh on iPhone 16 Safari after release `20773f6`. That earlier release clamped viewport offsets, but the dock still derived its bottom edge from asynchronously reported visual-viewport heights. The previous test held the height constant during its overscroll sequence and did not validate native rubber-band behavior.

[PR #277](https://github.com/porchday/porchday/pull/277), source `48508c4f411fd9ce54c1765bc2c26c7cf7269d42`, removes the dock's viewport-dependent bottom/width overrides and the app-wide viewport subscription. The dock returns to browser-owned `position: fixed; bottom: 0`. Open photo/video viewers retain their own viewport tracking and scroll locks. Pull-to-refresh and document scrolling remain enabled. With the software keyboard open, navigation follows the browser's native fixed positioning rather than an explicit JavaScript lift above the keyboard.

Merge `6fafcb5a6627bf51946af7bc9c458e8350873934` has the same tree as the reviewed source. No API, schema, encryption or native bridge code changed. Shared iOS/macOS WebShellRoot clients use the same implementation; no native binary was distributed.

## Validation

- Two new Chromium/WebKit tests failed before the change: changing viewport height moved the dock to 760px while the browser-fixed reference remained at 852px. They passed afterward, including independent height/offset samples, scrolling, rotation and desktop hiding.
- All 37 viewport/lightbox/gallery tests passed. Web typecheck, build and formatting checks passed.
- The actual local app passed dock geometry, scrolling and rotation checks in Chromium and WebKit. Encrypted photo/video playback, same-element rotation, keyboard/swipe paging, zoom/pan, boundaries, close and focus restoration also passed.
- Forward and rollback retained-asset checks passed.
- Exact-source [full push CI](https://github.com/porchday/porchday/actions/runs/52875080989), [full PR CI](https://github.com/porchday/porchday/actions/runs/52875117015), [iOS simulator CI](https://github.com/porchday/porchday/actions/runs/52875081304), [macOS build/tests](https://github.com/porchday/porchday/actions/runs/52875080999), secret scans and focused browser checks passed before merge. No failed run was waived or assertion weakened for this candidate.

## Hosted release

Deployment uses maintained tooling `e3df86c2c56f034d3561a8ca10f332dcb6870456`, including exact-source native parity and stable candidate-document gates. Existing immutable assets are retained for old tabs and rollback.

Staging rollback-ready version `6b206851-4fd9-4125-8ffe-dcd01ba823c4` passed 21 continuity samples; staging candidate `03cbeddb-2c10-48ad-b704-d37a4a4f0a1f` passed 23. Both passed browser acceptance with zero failed samples and zero remaining synthetic-account rows. Staging's exact served bundles, login/join routes and five consecutive matching candidate documents passed.

Production rollback-ready version `bc3fc292-92ab-4441-b3ea-6405fe9df4e8` passed 31 continuity samples, browser acceptance and complete cleanup, preserving the previous UI.

Production candidate `c0e7d11c-942a-4383-bb15-cad229ca120e` is live. It passed browser acceptance and 32 continuity samples with zero failures and two post-command samples. Exact served media bundles and login/join routes passed. All owned synthetic-account rows were removed and verified. No deployment failure or cleanup reconciliation occurred in this release.

## Limits and remaining acceptance

The regression establishes an application-level positioning problem; it does not emulate Safari's compositor or prove the complete physical-phone symptom resolved. WebKit also records [fixed-element rubber-band behavior](https://bugs.webkit.org/show_bug.cgi?id=315320); applicability to this device/browser version is unconfirmed.

Keep [#177](https://github.com/porchday/porchday/issues/177) open with `needs verification`. Confirm on a physical iPhone: pull-down and release at the top, browser toolbar expansion/collapse, keyboard opening/closing, portrait/landscape rotation and lightbox dismissal. Local simulated viewport changes and native CI do not substitute for that device check.

Hosted browser checks cover old-tab assets and fresh unauthenticated rendering; session continuity is separately sampled through authenticated APIs. Neither establishes all installed-native interactions or monthly availability. Prior release failures and its unsuccessful owner acceptance remain documented rather than being relabeled passed.
