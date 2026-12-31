# Inline sign-in and account help release — December 30, 2026

[PR #278](https://github.com/porchday/porchday/pull/278) is merged as `210c04a67b1ff2a202c41f1dad8730b6eae06282`. Its tree matches tested source `7b27c0359a7dbb1b8c013d745c940547c4b434ff`.

## Behavior

Password-backed accounts can enter their password and required authenticator code on the existing “Sign in again” screen without signing out. Successful confirmation preserves session identity and expiry and restores encrypted history. Failed or malformed backup reads offer Retry; recovery appears only for confirmed recovery-only backups or an explicit fallback.

The screen shares login styling and provides account switching plus Sign out, Join Porchday and Account help footer links. The public Account help route contains the relevant support/recovery actions and retains guarded signed-in deletion controls. Direct visits bootstrap the existing session. WebKit sign-out no longer waits indefinitely on browser push-subscription lookup; server session revocation remains required.

No API, schema, cryptographic protocol or native bridge code changed. Production iOS/macOS WebShellRoot clients share this UI. The alternate PreviousNativeApp entry requires DEBUG and the legacy-native-ui-testing flag; it is not the production entry point. No signed native binary was distributed.

## Validation

- [Local validation](local-signin-validation-2026-12-30.md): 76 focused regressions, two backend confirmation integrations, actual Chromium/WebKit aged-session password+TOTP unlock, encrypted-history restoration, account switching, remembered-device reload, key cleanup, responsive routes, typecheck and build.
- Exact-source [push CI](https://github.com/porchday/porchday/actions/runs/52901737715), [PR CI](https://github.com/porchday/porchday/actions/runs/52901744744), [iOS simulator checks](https://github.com/porchday/porchday/actions/runs/52901737991), [macOS build/tests](https://github.com/porchday/porchday/actions/runs/52901738159), secret scans and focused browser jobs passed. The maintained production native-parity gate passed.
- An earlier photo-calendar check exposed an incomplete invitation-list fixture. It reproduced against the previous app code. The fixture was corrected; composer identity, draft retention and page-error assertions were preserved. Full Chromium and WebKit draft checks passed.
- The PR post-detail job's first attempt timed out installing browser dependencies, before tests. Its unchanged retry passed. The first macOS attempt never acquired a hosted runner; its retry passed. These infrastructure failures were not treated as successful checks.
- Forward and rollback old-tab asset checks passed. Release tooling `e3df86c2c56f034d3561a8ca10f332dcb6870456` enforced exact-source CI/native parity, leases, provider observations and stable candidate-document checks.

## Hosted release and retained failures

Staging rollback-ready version `0528cb14-23bf-463a-bbb9-3663aeca9f31` passed 21 continuity samples and browser checks. Preparation initially stopped on a local evidence-file permission check, before activation; permissions were corrected and the retained upload was used.

The first final-source candidate `3b5ebb87-6430-4cf7-bb69-f831f8b95f29` automatically rolled back after one authorized-profile request exceeded the unchanged 5,000 ms deadline. Browser/asset checks passed, but that activation is retained as failed. The rollback was independently confirmed, ten fresh continuity samples passed, and all owned synthetic-account rows were removed. The timeout is recorded under [#55](https://github.com/porchday/porchday/issues/55#issuecomment-8244664159); its underlying cause remains unconfirmed.

A fresh staging candidate `6817e8bd-b5ae-4f0b-94e0-b60c19e4b435` passed browser acceptance, all 21 continuity samples, exact served sign-in bundles, login/join/account-help routes and five consecutive matching documents. No verification threshold was weakened.

Production rollback-ready version `15e524ab-7296-42d4-ae07-17ff0225c4f1` passed browser checks and all 22 continuity samples while preserving the previous UI.

Production candidate `f7caecd3-4988-433b-b703-673de359bdba` is live. It passed browser acceptance, all 29 continuity samples (including two after the command), exact served bundles and login/join/account-help route checks. All owned synthetic-account rows were removed and verified. Canonical provider state matches the accepted staging and production versions.

## Limits

Hosted browser checks cover retained assets and fresh unauthenticated rendering; authenticated API continuity is checked separately. Detailed inline password/2FA and encrypted-history interactions were tested in the actual local app. Physical iPhone Safari, installed-native and inbox acceptance are not claimed. Keep [#228](https://github.com/porchday/porchday/issues/228) open with `needs verification` for its broader outstanding recovery/device criteria.
