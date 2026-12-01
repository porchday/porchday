# Full seasonal palettes — November 30, 2026

Christmas, Hanukkah and Winter now change the full light/dark interface rather than only its wallpaper. Christmas uses evergreen and cranberry; Hanukkah uses royal blue and silver; Winter uses icy teal and slate. Shared surfaces, text, borders, controls, navigation, wordmarks and corn marks follow the palette. Dark media canvases retain readable captions in either scheme. Member artwork and square retro layout are retained.

Saved seasonal choices restore before first paint. Theme and color-scheme changes both update browser chrome; existing browser-local persistence and cross-tab synchronization remain intact. Bundled seasonal artwork is included in the offline shell.

## Deployment

- Source: `5e4d6ae0d7f4ab4d73550c2f1c5ded05dd6eecf6` (implementation `9218688`, media contrast refinement `5e4d6ae`).
- [PR #250](https://github.com/porchday/porchday/pull/250) merged into main as `d9405015dd1d124a126782697b2cd96f52035f82`.
- Staging frontend: `c7ac5f2a-3f54-49ea-bc3d-16c481ba9996`.
- Production frontend: `7ea89583-e9cb-44d6-aadb-637411110596`, activated at 2026-12-01T01:41:18.348Z and hosted palette checks passed at 2026-12-01T01:41:49.019Z (November 30 Pacific).
- API workers, schema, native bridge and native icon catalogs were unchanged. Browser/PWA snowy icon bytes remain verified.

## Verification

Web build/typecheck and 41 focused appearance/icon tests passed. Chromium and WebKit each exercised all 12 theme × scheme × viewport combinations (1280px and 390px) on synthetic member/login screens. Assertions cover distinct palettes, no autumn-orange branding/chrome, text and primary-button contrast, dark media canvas/caption contrast, reload/cross-tab/reset behavior, and no horizontal overflow. The browser regression is now part of CI.

Exact-source [web CI](https://github.com/porchday/porchday/actions/runs/46552409599), [secret scan](https://github.com/porchday/porchday/actions/runs/46552409665), [iOS simulator](https://github.com/porchday/porchday/actions/runs/46552409588), [macOS](https://github.com/porchday/porchday/actions/runs/46552409598), and separate browser workflows passed.

The maintained release controller verified retained assets, compatible rollback, existing-tab/fresh-tab rendering, and authenticated readiness/profile/feed/revocation/logout behavior. Staging had 15 continuity samples and production had 17, with zero failed samples. All owned test sessions were revoked and fixture rows removed. Hosted checks repeated the 12 appearance combinations in staging and production, verifying palette/chrome/branding, persistence, layout and exact artwork/icon bytes; domain/PWA routing checks passed.

Staging activation preparation initially stopped on a missing composition-audit record and private-file permissions. The read-only preparation evidence was retained, the record completed and permissions corrected, and the original verified inactive upload resumed. No activation had been dispatched at those stops, and no provider upload was replayed.

## Native follow-up

The same hosted responsive UI runs in persistent iOS/macOS WKWebViews and uses the existing appearance bridge. Exact-source native automated checks passed; physical-device visual acceptance remains pending under [#248](https://github.com/porchday/porchday/issues/248). This palette change needs no new native bridge or icon binary. Earlier signed distribution follow-ups for the snowy native app icon remain separate; no signed release is claimed here.
