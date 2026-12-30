# Media viewer release, December 30, 2026

Status: merged and deployed to staging and production. Earlier failed staging attempts are retained below.

PR #268 merged as `be83481e1dda7d962e20cd487709e5619d452ad1`; PR #269 merged as `52a5c97` with an identical tree to the tested candidate `0a4c8e46b0d02fa9ce7cb455d94c3fecc5281337`.

The candidate includes unified photo/video lightboxes, mixed-media navigation, full-width bounded feed frames, captions above media, audience labels, centered square play controls, compact hover/focus navigation, subtle close focus styling, and forward swipe dismissal past the last item. Photo-only mosaic experiments are excluded.

## Validation

- Exact-source Verify [52825088865](https://github.com/porchday/porchday/actions/runs/52825088865), iOS [52825088931](https://github.com/porchday/porchday/actions/runs/52825088931), and macOS [52825088888](https://github.com/porchday/porchday/actions/runs/52825088888) passed. Secret scan and feature browser workflows passed.
- 23 local gallery/layout checks passed. Actual local app encrypted playback, seeking, mixed navigation, focus return, touch gestures, control-strip exclusion and zoomed dragging passed in Chromium/WebKit.
- Portrait → landscape → portrait retained the video element and playback position. Final short-landscape CSS was checked at exact candidate source; actual playback evidence preceded only that CSS change.
- Local forward and rollback retained-asset checks passed. Physical-phone/native-shell acceptance remains pending; no new native binary was distributed.

## Hosted outcome

The initial media build `41b8711` passed staging. Final rollback-ready staging version `8c337795-e897-49b5-bfe6-47fb66fe63a7` passed browser checks and 27 continuity samples with zero failures.

Final candidate activation `037fd060-3f0d-402e-bd1b-f3bbcd34b781` and a fresh attempt `55cb07aa-998c-4cd1-bba6-7efe7c3f913b` both failed `newDocumentMatches`. Both fresh pages rendered, old documents and four lazy modules were retained, and JavaScript/MIME error counts were zero. The maintained controller rolled both attempts back. The actual mismatching HTML was not retained, so delivery/convergence is an investigation, not a confirmed cause. Acceptance checks were not weakened.

First recovery recorded 28 samples including two reconciliation samples, zero failures. Second recovery recorded 34 including two reconciliation samples and one failed sample containing transport errors during rollback. Both recovered sessions and denial checks passed; both attempts removed their owned temporary accounts and verified zero remaining fixture rows. The release lock is free.

## Cause and verification fix

A read-only diagnostic capture retained 236 fetch/browser responses containing only the exact reviewed baseline or candidate HTML. It observed the candidate and then the previous document again from the LAX edge. The verifier's single response could reject a valid rollout or accept it before delivery stabilized. The original failed attempts did not retain response bodies; the later capture reproduces the interleaving rather than retroactively identifying their exact bodies.

Maintained pinned release tooling [e3df86c](https://github.com/porchday/porchday/commit/e3df86c2c56f034d3561a8ca10f332dcb6870456) allows a bounded read-only convergence window only for exact reviewed baseline HTML and requires five consecutive candidate documents. Each attempt retains timestamps, expected/observed hashes, response status and allowlisted cache state. Unknown HTML, rendering failures and JavaScript/MIME errors remain failures. No activation retry or authorization bypass was added.

50 focused tests passed, including real Chromium interleaving, bounded exhaustion, unknown-document rejection, cancellation and request restrictions. Both tooling TypeScript configurations and formatting passed. Exact-source tooling [CI 52831525331](https://github.com/porchday/porchday/actions/runs/52831525331) and secret scan passed.

## Final deployment

| Phase | Active frontend version | Continuity samples | Failed samples |
| --- | --- | ---: | ---: |
| Final staging | `bade41f3-5d77-42fd-b570-93cafb3a42d9` | 21 | 0 |
| Production rollback preparation | `08678558-0903-4ba4-a9cd-3eee90a715ab` | 26 | 0 |
| Final production | `d48c8c02-a728-4fcb-ad38-a8f7a1c1522e` | 28 | 0 |

Final staging used the unchanged media source and passed its browser gate; a separate read-only run of the corrected observer passed five consecutive candidate documents. Both production phases used the corrected observer, maintained activation CLI and exact-source native-parity gate. Final production returned candidate, candidate, baseline, then five candidate documents. The new gate retained the baseline regression and accepted only after stability. Old-tab assets and rendering passed.

Staging and production deployed media bundles match the reviewed SHA-256 manifests; login/join routes and authenticated continuity passed. Both production phases removed all owned fixtures and verified zero remaining rows. The release lock is free. Backend/schema were unchanged; no native binary was distributed. Production source is `0a4c8e46b0d02fa9ce7cb455d94c3fecc5281337`, identical to merged PR #269.

## Follow-up

[#3](https://github.com/porchday/porchday/issues/3): this document-convergence defect is fixed and verified in production. Broader release-verification and availability acceptance remains open; preserve earlier failed receipts and their limits.

[#181](https://github.com/porchday/porchday/issues/181): real-device photo/video navigation, playback and rotation acceptance remains outstanding.
