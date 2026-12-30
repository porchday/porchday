# Landscape lightbox follow-up, December 30, 2026

Owner reported that fullscreen photos stayed too small after rotating an iPhone 16 in Safari. The viewer reserved 68px for its toolbar and 60px for captions, including empty captions. A 4:3 fixture at 844×390 displayed at 349×262. The fix displays it at 520×390 without cropping.

In short landscape viewports, controls and captions overlay the available media area. Empty captions reserve no space. Video captions remain above the actual video control strip, including ultrawide videos. Rotation refits the mounted media rather than restarting playback.

PR [#271](https://github.com/porchday/porchday/pull/271) merged as `34a272c04615ae97ccad8799c1bdd62afb793317`, with an identical tree to tested source `20b7b96ac207cf4baf7241d21e2d59e0dcc60077`.

## Validation

- 27 local gallery/layout tests passed. Actual-app encrypted playback and mixed-media navigation passed in Chromium and WebKit, including portrait → landscape → portrait, same-element playback continuity, control-strip clearance, keyboard/swipe navigation, zoomed dragging and focus return.
- Exact-source [web CI](https://github.com/porchday/porchday/actions/runs/52838226241), [iOS simulator](https://github.com/porchday/porchday/actions/runs/52838226788) and [macOS](https://github.com/porchday/porchday/actions/runs/52838226370) passed. Secret scanning and feature browser checks passed.
- The first [PR verification attempt](https://github.com/porchday/porchday/actions/runs/52838236757) timed out on a WebKit fit/centering assertion. The independent push run passed, all eight local layout checks passed without observed retries, and attempt 2 passed unchanged. The intermittent assertion's cause is not established; retain it as a validation investigation under #181 rather than treating the initial failure as erased.
- Retained-asset forward and rollback checks passed. Both native shells share the hosted implementation; no bridge or native binary change was made.

## Deployment

| Phase | Frontend version | Session samples | Failures |
| --- | --- | ---: | ---: |
| Staging rollback preparation | `d28c7d4f-e81e-4479-b451-82c4fa7176e5` | 29 | 0 |
| Staging candidate | `cad4bae7-1d5a-412e-889a-703fb3cd9d97` | 31 | 0 |
| Production rollback preparation | `e59a9d1c-42a5-4582-8c16-5a97496823d4` | 25 | 0 |
| Production candidate | `84e7872a-2e01-40f8-b1e4-fdf967bb39f3` | 42 | 0 |

The maintained activation CLI used pinned tooling `e3df86c2c56f034d3561a8ca10f332dcb6870456`, including the exact-source native-parity gate and five-consecutive-document browser acceptance. Hosted media bundles matched the reviewed manifests. Login/join checks, existing-session continuity and denied-session checks passed. Owned temporary accounts were removed with zero remaining fixture rows, and the release lock was released. Backend/schema were unchanged.

## Remaining acceptance

Physical iPhone 16 Safari and installed-native confirmation remain pending in [#181](https://github.com/porchday/porchday/issues/181). Existing tabs intentionally retain their prior bundle; refresh Safari, reopen the photo and rotate again to review this version. No unperformed device check is recorded as passed.
