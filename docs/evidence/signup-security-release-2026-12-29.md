# Signup security release — December 29, 2026

PR [#265](https://github.com/porchday/porchday/pull/265) merged as `5de04a332c51dd2bc9aa1d4a1a3d287a42bf34b2`. Its tree is identical to tested release candidate `16bce2bd088125f018cdb49af61db395183bd8a9`.

New accounts retain email/password sign-in and require a passkey or authenticator as 2FA. Encryption keys are generated and backed up automatically using the password; saving a separate recovery secret is optional. Existing credentials, encryption passkeys and recovery envelopes remain supported. Password reset does not erase encrypted history; access requires the previous password or a saved recovery method. No SMS or 2FA bypass was added.

## Deployment

| Environment | API version | Frontend version |
| --- | --- | --- |
| Staging | `e26af0e8-07c6-4813-90d1-af48c3763055` | `f62be39c-8ad7-4fbd-bf85-a5625690f8ab` |
| Production | `261af6ea-a4f4-454e-8a78-fb09c1966fb4` | `1449b819-3661-4e53-a473-bde95570f9bc` |

Production API and both frontends use candidate `16bce2b`. Staging API source `a5572a2` preserves the staging-specific denial runtime while applying the same signup changes. Additive migrations 083–087 passed local rehearsal and hosted catalog-delta verification before activation. Existing immutable assets were retained; assembly/upload share a 128 MiB aggregate bound with boundary tests. Reader-floor receipts require retaining an API supporting the new MFA, sign-in-passkey and password-capsule records; an older API is not an automatic rollback after these records exist. Frontend rollback packages were activated and verified before promotion.

The maintained activation tooling enforced exact-source CI, native parity, provider/schema checks, public assets, old-tab/new-tab browser acceptance and authenticated session continuity. Production frontend browser acceptance passed, but its first finalization reported an error. Resuming the original terminal operation completed read-only reconciliation/local finalization without another provider deployment. All 29 original continuity samples were healthy; the cause of the initial finalization error is unconfirmed and remains a release-tooling investigation under #3.

## Verification

- Full [Verify Porchday](https://github.com/porchday/porchday/actions/runs/52653847408), browser checks and secret scans passed on the exact candidate.
- Exact-source [iOS simulator](https://github.com/porchday/porchday/actions/runs/52653847269) and [macOS](https://github.com/porchday/porchday/actions/runs/52653847289) builds/tests passed. A duplicate PR macOS run initially lacked a hosted runner and passed on retry.
- Local end-to-end tests covered invitation signup, email verification, TOTP, virtual passkeys, automatic encryption setup, legacy upgrade, encrypted-history restore, password change and password-reset recovery.
- Staging and production API checks verified mandatory MFA, refusal to disable required MFA, password-derived credential login, TOTP verification, encrypted-backup upload/readback/decryption and sign-out revocation.
- Hosted Chromium flows in both environments verified TOTP and virtual-passkey enrollment, automatic backup and entry to the feed, encrypted-post creation, subsequent login and decryption, legacy-credential upgrade, and password change preserving encrypted content.
- Owned synthetic fixtures and sessions were cleaned up. Existing-session continuity, rejected signed-out cookies, health checks, retained assets and cold lazy modules passed during each activation.

## Remaining verification

The owner confirmed real mobile-browser passkey setup in the preview. Hosted acceptance used virtual authenticators and preverified synthetic accounts; it does not establish physical-provider behavior, production email delivery/inbox receipt, or installed-native acceptance. No signed native installer, TestFlight or App Store release was made here. Keep #264 and #228 labeled `needs verification` for those checks. Long-term retained-asset policy and the unconfirmed finalization error remain under #3.
