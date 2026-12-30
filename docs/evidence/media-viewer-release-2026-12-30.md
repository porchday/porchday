# Media viewer release, December 30, 2026

Status: merged, final production deployment held after failed staging acceptance.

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

Staging remains on `8c337795-e897-49b5-bfe6-47fb66fe63a7`, serving the initial media build. Production remains on `1449b819-3661-4e53-a473-bde95570f9bc`; the new media UI has not been activated there. Earlier production rollback upload `aecf53ec-f50e-483f-9531-35b383f69193` remains inactive. Backend and schema were not changed.

## Follow-up

[#3](https://github.com/porchday/porchday/issues/3): retain expected/observed document digests and sanitized response metadata, identify the mismatch, and pass the unchanged staging acceptance gate before production. Preserve both failed receipts. Do not infer successful delivery from rendered login alone.

[#181](https://github.com/porchday/porchday/issues/181): final deployment plus real-device photo/video navigation, playback and rotation acceptance remain outstanding.
