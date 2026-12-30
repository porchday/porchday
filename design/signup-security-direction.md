# Signup security direction — December 29, 2026

Owner-approved replacement for the authenticator-only onboarding candidate in PR #265. This document records the intended behavior; it is not implementation or deployment evidence.

## User journey

1. Keep invitation-bound email/password signup and email verification.
2. Require verified 2FA for new accounts. Offer a user-verified sign-in passkey first, an authenticator app as the visible alternative, and Sign out as a separate exit. Each path must work on one phone; QR scanning must not be necessary.
3. Automatically create and securely back up encryption keys using the password-backed design before admitting a new member to private-content creation. The server must not gain a content-decryption credential.
4. Enter the app without requiring a recovery-kit download, saved-secret checkbox, or backup-code acknowledgement. Offer a dismissible recovery reminder after onboarding and a permanent action in security settings. Saving recovery material remains optional.

SMS was removed from scope by the owner on December 29. No SMS provider is needed. There is no skip option; signing out leaves enrollment incomplete. A sign-in passkey is not automatically an encryption-recovery credential. Do not equate WebAuthn availability with successful enrollment or encryption-recovery compatibility.

## Recovery behavior

Users who postpone recovery setup must receive a concise explanation: forgetting their password and losing usable trusted-device access can leave existing encrypted content inaccessible. Email/SMS account recovery alone cannot decrypt it. Preserve existing users' passwords, recovery methods, passkeys and historical-key access.

## Delivery dependencies and acceptance

- #264: implement verified sign-in passkey enrollment and enforcement alongside the existing authenticator support. The exit must sign out without marking enrollment complete. Preserve mandatory new-account 2FA.
- #228: complete and validate password-backed encrypted-key storage and recovery before removing the current mandatory key-recovery onboarding. Simply hiding the existing gate is not this design.
- Passkey user verification and all alternate login routes must enforce the new-account policy server-side. Existing recovery passkeys must not be silently treated as sign-in credentials.
- Verify new/existing account behavior, password changes and resets, lost-phone recovery, postponed recovery setup and existing encrypted history. Record real passkey and physical-device acceptance separately from mocked preview tests.
- Preserve web/iOS/macOS parity. The current preview remains the authenticator-based candidate until these dependencies are implemented and tested.

Tracking: #264 and #228. No production rollout is represented by this decision.

## Interactive UI candidate

`apps/web/src/MfaEnrollment.tsx` implements the passkey-first chooser, directly visible authenticator alternative, same-phone authenticator setup, cancellation/errors and a separate Sign out action. It accepts an enrollment service. `RequiredMfaSetup` now connects the mandatory account gate to the existing real authenticator endpoints and checks server status after verification. It hides sign-in passkeys until that server implementation exists. Verification adapters must resolve only after successful server verification.

Run `node scripts/preview-mfa-enrollment.mjs` from the repository root with Node 24 to open the isolated UI preview at `http://localhost:5182/`. It simulates enrollment and sign-out, creates no passkeys and changes no real account. The synthetic verification code is `123456`. This is visual/interaction evidence only, not live WebAuthn interoperability evidence.

Validation: current focused Chromium/WebKit tests cover cancelled passkey setup, rejected authenticator codes, successful enrollment, sign-out without completion, absence of SMS/skip, unavailable passkeys and 200% text resizing. Real sign-in passkey integration remains outstanding.

Local real-authenticator trial: use the actual app at port 5181; port 5182 remains simulation only. The existing library still requires password confirmation and recent authentication. Four focused Chromium/WebKit tests and the web build passed for the adapter/UI changes; account enrollment by the owner, real-device acceptance and production deployment remain pending. The password-backed encryption and optional recovery-nudge redesign is still separate unfinished work.

## Working local candidate — December 29

The actual web/API app now implements both enrollment methods, automatic encrypted-key setup and the dismissible recovery reminder. This supersedes the implementation-status paragraphs above; port 5182 remains a simulation, while port 5181 uses the real local API.

- WebAuthn uses SimpleWebAuthn with origin/RP/challenge checks and required user verification. Registration is bound to a fresh verified-email session. Sign-in requires the password first and consumes the existing second-factor challenge. Successful initial enrollment revokes other password-only sessions. Existing recovery passkeys remain separate.
- New clients derive a separate authentication credential using PBKDF2-SHA256 with 600,000 iterations, a random per-account salt and an authentication-specific domain. The service hashes that credential normally; it does not receive the content-unlocking password. A k-anonymous breached-password check receives only a five-hex-character SHA-1 prefix. Legacy logins remain supported and accounts without encryption keys can upgrade their credential before initial key backup.
- The existing random recovery secret and OpenPGP key backup are retained. A versioned PBKDF2-SHA256/AES-GCM capsule protects that secret, with random salt/nonce and authenticated member/fingerprint binding. The client verifies both the local representation and a readback before entering the app. Key material stays transient unless the member explicitly chooses remembered-device storage.
- Password login hands off non-extractable password material across 2FA for at most ten minutes. A fresh authenticator enrollment can reuse the already verified authentication credential once. No password handoff is written to browser storage. Sign-out clears it.
- Password changes compare and replace the capsule in the credential transaction. Resetting an email login password does not overwrite old encrypted history. A recovered old password/secret can prove possession of the recovery private key and rewrap the backup for the freshly authenticated password. Older clients appending devices preserve the password capsule.
- Recovery-note saving is available in Account & keys; onboarding never claims a note was saved. Existing legacy backups continue through their existing unlock/recovery routes.

Validation uses synthetic accounts and a browser virtual authenticator. Real owner passkey prompts, native parity and production rollout remain pending. No trusted-device 30-day MFA exemption was added.

Owner acceptance, December 29: the owner reported that passkey setup worked on their phone through the isolated HTTPS preview. This verifies that browser/device path; it is not installed-native or production evidence.
