# Signup security direction — December 29, 2026

Owner-approved replacement for the authenticator-only onboarding candidate in PR #265. This document records the intended behavior; it is not implementation or deployment evidence.

## User journey

1. Keep invitation-bound email/password signup and email verification.
2. Require verified 2FA for new accounts. Offer a user-verified sign-in passkey first, SMS to a verified phone number as the fallback, and an authenticator app under Other options. Each path must work on one phone; QR scanning must not be necessary.
3. Automatically create and securely back up encryption keys using the password-backed design before admitting a new member to private-content creation. The server must not gain a content-decryption credential.
4. Enter the app without requiring a recovery-kit download, saved-secret checkbox, or backup-code acknowledgement. Offer a dismissible recovery reminder after onboarding and a permanent action in security settings. Saving recovery material remains optional.

SMS is approved as an authentication tradeoff, not a way to decrypt old content. A sign-in passkey is not automatically an encryption-recovery credential. Do not equate WebAuthn availability with successful enrollment or encryption-recovery compatibility.

## Recovery behavior

Users who postpone recovery setup must receive a concise explanation: forgetting their password and losing usable trusted-device access can leave existing encrypted content inaccessible. Email/SMS account recovery alone cannot decrypt it. Preserve existing users' passwords, recovery methods, passkeys and historical-key access.

## Delivery dependencies and acceptance

- #264: implement verified passkey/SMS enrollment and sign-in enforcement, preserving authenticator choice. SMS delivery requires provider configuration, phone verification, resend/attempt limits, abuse/spend controls and safe phone-change/recovery handling. No SMS delivery integration currently exists in the inspected API.
- #228: complete and validate password-backed encrypted-key storage and recovery before removing the current mandatory key-recovery onboarding. Simply hiding the existing gate is not this design.
- Passkey user verification and all alternate login routes must enforce the new-account policy server-side. Existing recovery passkeys must not be silently treated as sign-in credentials.
- Verify new/existing account behavior, password changes and resets, lost-phone recovery, postponed recovery setup and existing encrypted history. Record real SMS and physical-device acceptance separately from mocked preview tests.
- Preserve web/iOS/macOS parity. The current preview remains the authenticator-based candidate until these dependencies are implemented and tested.

Tracking: #264 and #228. No production rollout is represented by this decision.

## Interactive UI candidate

`apps/web/src/MfaEnrollment.tsx` implements the method chooser, SMS number/code screens, same-phone authenticator setup, cancellation/errors and resend timing. It accepts an enrollment service; it is deliberately not wired to the production account gate before the server implementations exist. Verification adapters must resolve only after successful server verification.

Run `node scripts/preview-mfa-enrollment.mjs` from the repository root with Node 24 to open the isolated UI preview at `http://localhost:5182/`. It simulates all methods, sends no texts, creates no passkeys and changes no account. The synthetic verification code is `123456`. This is visual/interaction evidence only, not live SMS or WebAuthn interoperability evidence.

Validation: web typecheck/build and 14 browser tests pass, including Chromium/WebKit method selection, cancelled passkey setup, invalid codes, resend cooldown, changed phone number, same-phone authenticator setup and 200% text resizing. SMS provider setup and real sign-in passkey integration remain outstanding.
