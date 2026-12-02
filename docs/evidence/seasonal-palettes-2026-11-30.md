# Full seasonal palettes — November 30, 2026

Christmas, Hanukkah and Winter now change the full light/dark interface rather than only its wallpaper. Christmas uses evergreen and cranberry; Hanukkah uses royal blue and silver; Winter uses icy teal and slate. Shared surfaces, text, borders, controls, navigation, wordmarks and corn marks follow the palette. Dark media canvases retain readable captions in either scheme. Member artwork and square retro layout are retained.

Saved seasonal choices restore before first paint. Theme and color-scheme changes both update browser chrome; existing browser-local persistence and cross-tab synchronization remain intact. Bundled seasonal artwork is included in the offline shell.

## Deployment

- Final source: `7e19e84a0d90e041c2c1a644eaadade1cc84b305` (full palette implementation `9218688`/`5e4d6ae`, focused keyboard-link contrast correction `7e19e84`).
- [PR #251](https://github.com/porchday/porchday/pull/251) merged the keyboard contrast correction as `bfdbadbd8d4d2e90b25286561eda19d95235d28d`.
- [PR #250](https://github.com/porchday/porchday/pull/250) merged into main as `d9405015dd1d124a126782697b2cd96f52035f82`.
- Staging frontend: `58f3d3fe-f4b2-446e-905d-7dd921c59aba`.
- Production frontend: `fcb35475-4068-4849-aa97-c225aacc6bee`, activated at 2026-12-01T02:11:43.083Z and hosted palette/focused-link checks passed at 2026-12-01T02:12:15.025Z (November 30 Pacific).
- API workers, schema, native bridge and native icon catalogs were unchanged. Browser/PWA snowy icon bytes remain verified.

## Verification

Web build/typecheck and 41 focused appearance/icon tests passed. Chromium and WebKit each exercised all 12 theme × scheme × viewport combinations (1280px and 390px) on synthetic member/login screens. Assertions cover distinct palettes, no autumn-orange branding/chrome, text and primary-button contrast, dark media canvas/caption contrast, focused keyboard skip-link contrast of at least 4.5:1, reload/cross-tab/reset behavior, and no horizontal overflow. The browser regression is now part of CI.

Exact-source [web CI](https://github.com/porchday/porchday/actions/runs/46555824588), [secret scan](https://github.com/porchday/porchday/actions/runs/46555824649), [iOS simulator](https://github.com/porchday/porchday/actions/runs/46555824550), [macOS](https://github.com/porchday/porchday/actions/runs/46555824693), and separate browser workflows passed.

The maintained release controller verified retained assets, compatible rollback, existing-tab/fresh-tab rendering, and authenticated readiness/profile/feed/revocation/logout behavior. Staging had 17 continuity samples and production had 15, with zero failed samples. All owned test sessions were revoked and fixture rows removed. Hosted checks repeated the 12 appearance combinations in staging and production, verifying palette/chrome/branding, persistence, layout and exact artwork/icon bytes; domain/PWA routing checks passed.

Staging activation preparation initially stopped on a missing composition-audit record and private-file permissions. The read-only preparation evidence was retained, the record completed and permissions corrected, and the original verified inactive upload resumed. No activation had been dispatched at those stops, and no provider upload was replayed.

The final live review found a keyboard skip link using pale text ink as its background in dark mode. The correction pairs a solid background with white text; the real link is explicitly focused and contrast-checked in local CI and hosted acceptance. Initial staging verification also caught a retained JavaScript module returning HTML during propagation. The same operation was safely rolled back and test fixtures cleaned up before a fresh staging attempt passed. The convergence-timing investigation remains tracked in #3; no uncertain provider POST was replayed.

## Native follow-up

The same hosted responsive UI runs in persistent iOS/macOS WKWebViews and uses the existing appearance bridge. Exact-source native automated checks passed; physical-device visual acceptance remains pending under [#248](https://github.com/porchday/porchday/issues/248). This palette change needs no new native bridge or icon binary. Earlier signed distribution follow-ups for the snowy native app icon remain separate; no signed release is claimed here.
