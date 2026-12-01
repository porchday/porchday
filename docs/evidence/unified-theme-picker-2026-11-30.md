# Unified theme picker — November 30, 2026

Owner-requested simplification tracked in [#248](https://github.com/porchday/porchday/issues/248), implemented in [PR #252](https://github.com/porchday/porchday/pull/252), source `e9f9d36d1704b0d50cf7994e8e87d6f5794664f3`.

The footer Theme picker offers Christmas, Hanukkah, Winter and year-round Clean. The seasonal set is manually curated; no calendar-driven switch is claimed. Clean has a neutral palette in light and dark modes. Legacy Autumn/generated-pattern preferences fall back to Clean without being rewritten. The previous Thanksgiving request [#211](https://github.com/porchday/porchday/issues/211) is deferred to a future seasonal rotation.

Profile wallpaper, color, font, section-order and wall-background controls/rendering are removed from the shared UI and legacy Swift profile views. Profile/cover photos, bios, interests and status remain editable. Existing encrypted appearance fields and background-photo references are preserved without deletion or reattachment. New profiles initialize empty personal fields while preserving the existing revision/race guards.

Local validation passed 404 web tests in 68 files, typecheck and production build. Chromium and WebKit passed 16 theme × scheme × viewport combinations each, including member/login rendering, branding, focused-link contrast, neutral Clean backgrounds, media canvases, reload and cross-tab synchronization. Synthetic legacy-profile fixtures confirm retired appearance no longer affects walls and the settings page has only one four-choice Theme picker. Forward and both rollback open-tab asset checks passed.

The native shell appearance observer now includes color-scheme changes. Exact-source native CI is required for activation. Shared hosted UI receives this release; no newly signed installer or TestFlight distribution is claimed. Physical-device appearance remains needs verification under #248, with signed icon/bridge distribution tracked separately under #49/#114.

## Verification and deployment

Merged into main as `4e1d58f443754e2e0ab28599e43fed548c813753`. Exact-source checks passed:

- [Full CI](https://github.com/porchday/porchday/actions/runs/46561359627)
- [Secret scan](https://github.com/porchday/porchday/actions/runs/46561359647)
- [iOS simulator/tests/launch](https://github.com/porchday/porchday/actions/runs/46561359593)
- [macOS build and contracts](https://github.com/porchday/porchday/actions/runs/46561359733)

Staging frontend `0ea651ab-b230-4d2b-831b-5fcd414dc58f` passed activation, authenticated continuity, session denial, retained assets, hosted routes and all 16 palette/scheme/viewport combinations. Owned verification fixtures were removed after the release checks.

Production frontend `a977a405-cfb8-48fc-8355-5c62298290da` passed activation at `2026-12-01T02:48:26.535Z` with 16 continuity samples and zero failures. Owned verification fixture rows remaining: 0. Hosted routes and all 16 theme/scheme/viewport combinations passed. `/health` reports the expected frontend version; backend `8a692f8f-3b8e-403e-b74a-8c46eae29561` is unchanged.

Private activation proofs, screenshots, fixture cleanup and health reports are retained under the local `unified-themes-v2-20261130` release evidence directory. The earlier candidate was stopped before any upload or activation after local visual review found the legacy brown Clean backdrop; the corrected source above is the deployed candidate.

Independent post-release monitoring recorded 10 healthy probes with zero failures from `2026-12-01T02:49:05.021Z` through `2026-12-01T02:52:05.041Z`. This bounded window does not establish sustained availability or physical-device acceptance.
