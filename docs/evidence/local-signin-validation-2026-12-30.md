# Local sign-in and account-help validation — December 30, 2026

Candidate source: c7e9ec7 on codex/unlock-routing. Local app only; no merge or deployment. Tracks #228.

## Results

- 76 tests passed across 17 focused web/API test files: inline unlock routing, account-help access and switching, push cleanup, sign-out, account deletion, routes, legacy encrypted-history recovery, recovery walkthrough/check/completion/selection, virtual passkey recovery, required MFA and MFA enrollment, notification enrollment, and recent-auth behavior.
- Two backend integration tests passed against a newly created disposable local database, subsequently removed: confirmation rate/origin checks; aged-session password confirmation, member/session binding, unchanged session expiry and required MFA. The other 33 tests in that integration file were deliberately not selected, not claimed as passed.
- Web typecheck and production build passed.
- Actual local Chromium and WebKit: password+TOTP login restores existing encrypted posts; reload without remembered keys asks for password; remember-device reload restores content; sign-out clears saved device keys; failed backup lookup retries with the bounded login handoff.
- Actual local Chromium and WebKit: age only a synthetic test session, enter password and required TOTP in place, verify existing posts decrypt and session ID/expiry remain unchanged, visit account help directly, switch accounts, sign back in and sign out.
- Eight routes (/account-help, /login, /join, /forgot, /verify, /stolen-account, /recovery, /appeals) rendered in both engines at widths 320, 390 and 844 without horizontal overflow.

## Defects found and corrected

1. WebKit stalled in PushManager.getSubscription during sign-out. Encryption-key cleanup had completed, but server sign-out was never requested. Browser subscription cleanup now skips ungranted notification permission and has a 1.5-second bound when permission is granted. Server session revocation remains required; local notification preview keys are cleared first. Tests cover skipped lookup, stalled lookup and normal unsubscribe.
2. Direct /account-help did not bootstrap an existing authenticated session, rendering guest links. Added it to the session-bootstrap routes and verified the actual signed-in page/account switch.

Account-switch tests also verify that failed server logout does not navigate away, and joining first completes logout. No real member deletion was performed.

## Test-harness notes and limits

Release CI exposed an existing incomplete photo-calendar fixture: `/platform-invitations` returned `{ok:true}` instead of its list response. If it resolved before leaving Connections, the invitation component threw and remounted the test tree, failing the composer-identity assertion. Reproduced with both candidate and previous `main.tsx`. The fixture now returns an empty invitation list and waits for that list to render before navigating back. The original composer identity, retained-draft and page-error assertions remain intact; the full Chromium check passes.

Initial overlapping synthetic-account runs caused transient later-login failures; final real-session runs were sequential. Service-worker interception hid an injected network failure in WebKit; the fault-injection run disables service workers, while the real aged-session/account-switch run uses normal service-worker behavior.

WebKit automation is not physical iPhone Safari acceptance. No new native iOS/macOS build/test, production mail delivery, physical passkey prompt or deployment was performed. Existing native release gates remain required before production. No credentials or recovery material are included here.
