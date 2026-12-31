# Native parity release policy

The owner requires iOS and macOS to catch up before every forward production release. Web, iOS and macOS are one product release scope; browser-only features are not silently accepted as native parity. Shared SwiftUI code implements both native targets. Platform-appropriate controls are acceptable; equivalent behavior, permissions, history, recovery and data ownership are required.

`docs/native-parity.json` is the machine-readable capability checklist. Version 2 separates `implementation` from the `ios`/`macos` acceptance status. Both implementations must be `implemented`; missing implementation still blocks production. Hosted-native interoperability and physical-device acceptance may remain `pending` with `followUpIssues` links and do not block production. Evidence remains honest: a pending check is not a pass. Version 1 matrices retain their historical all-verified meaning. `scripts/release-native-parity.ts` reads this matrix from the exact candidate commit and verifies successful exact-source **push** runs and jobs for both native workflows. Native CI runs for every push, including backend-only changes. The maintained activation CLI invokes this check before fresh production activation; it leaves already durable recovery/rollback intents usable.

Private release wrappers and pinned release-tool worktrees must be updated to include this gate before their next forward production release. Using an old tool pin to bypass the gate is prohibited. No unverified device behavior, installer, TestFlight build or App Store listing may be marked complete. Signing/distribution evidence remains #49/#114; push-device evidence remains #7. The matrix is deliberately pending while this parity pass is under validation.

## navigation

Shared MainTabs uses Feed, Share, Albums, Connections, More. Desktop adds Groups, Notifications, My wall, Feature additions and Settings. More retains Builder chat and logout. Feed uses a stack icon; feature additions uses a code icon. Validate real iPhone/iPad/Mac layouts and access gates.

## feed

NativeFeed uses the same authorized `/photo-feed` API as web, with Everything/Posts/Photos and Only me/Friends/Family/Friends & Family/Extended family/Community. Default Everything + Friends & Family includes own activity and independent photos. Server controls deduplication and publication ordering; client filters never expand permissions. Calendar uses photo dates, separate from post dates, with older months above and newer below. Pagination, signature failures and refresh need acceptance.

## albums

NativeAlbums implements create, list, role-based access, people/permissions, rename, leave, deletion, ownership transfer, existing-photo selection and Share routing. Existing picker retains partial progress and closes on complete success. Adding album access preserves prior grants. Read-only members cannot add; admin sharing refresh preserves the original owner proof. Validate revoked/blocked recipients, revision conflicts and restored keys.

## photo-sharing

Shared NativePhotos publishes encrypted independent photos/videos and verifies source proof, metadata and bytes. Stable draft IDs reconcile uncertain publication. Share offers Post/Photos without discarding the other draft. Albums preselect Share → Photos. Existing attachments can be adopted while the original post remains readable to its existing audience.

## photo-dates

Photo contexts require valid Gregorian dates; post contexts reject custom dates. Independent photo edits resign every accessible grant against its exact audience/revision and update linked source dates. Existing attachment-only date editing and selection/date controls require validation.

## audiences

Native crypto and sharing choices include Community and Extended family. Server audience snapshots define relationships; native clients do not infer access from display filters. Family is mutual. Social posts, attachments, and direct photos/videos publish to every ready eligible device while keyless direct connections retain eligibility for later encrypted catch-up. Pending eligibility grants no read access, is tied to the original connection, and is revoked on blocking, relabeling, or disconnect. Album administration retains its strict snapshot policy.

## invitations

Invitation UI and request send full-history by default or explicit future-only. Receipts display persisted choice; legacy missing values remain future-only. Connection choice remains independently directional.

## history

Native foreground catch-up refreshes eligible posts and independent photos, using server-derived recipients. Album additions share decryptable history; retry remains available. Bounded passes stop on logout/account change and preserve failures for retry. Validate second-degree changes independently of direct-connection history choice.

## portability

Native archive import/export now includes albums, standalone photos and attachment dates. Imports restore albums privately, retain earlier expiry deadlines and reconnect adopted post attachments using account-scoped stable identities shared with the web importer. A shared album cannot silently receive a private import. Multipart completeness and missing referenced media fail closed. Contract round-trip tests are added; hosted round-trip and interrupted-import acceptance remain tracked under #49/#114 as follow-up verification, not production prerequisites.

## notifications

Native inbox behavior remains separate from unread Feed receipts and opt-in new-feed alerts. Signed iOS 239 and macOS 198 support the shared implementation. APNs provider configuration is live; hardware delivery remains open under #7; simulator/build results do not establish actual lock-screen delivery.

## Release checklist

1. Compare candidate changes with all capabilities; implement both native equivalents in the same release or retain pending status.
2. Run cross-language crypto/contract tests, native build/tests on both platforms and relevant web/API regressions. Record skipped/failed checks.
3. Verify native workflows against the exact candidate source, not a previous branch or PR merge commit.
4. Complete staging acceptance, including old-client compatibility, privacy boundaries and uncertain-write handling.
5. Activate production only through updated maintained tooling with reviewed implementation parity and CI evidence. Hosted-native and physical-device checks are non-blocking follow-ups; retain pending statuses and issue links. Keep existing continuity, schema, rollback and artifact gates.
6. Record separately what is merged, hosted, signed, distributed and verified on devices. Close issues only when their acceptance is met.

## Photo conversations (issue #151)

The candidate adds the shared `NativePhotoInteractions` view to photos in Feed and Albums, a photo feed label, six reaction choices and encrypted comments. Web and native use the same `photo` audience protocol and own-contribution archive section. Photo-sharing/feed/albums/portability rows remain pending until hosted cross-client and device checks verify the candidate. Exact-source build results are recorded on #151; no matrix row is promoted by compilation alone.

## Owner policy update — November 4, 2026

Hosted-native and physical-device checks are no longer prerequisites for pushing to production. The version 2 matrix records the already implemented shared SwiftUI capabilities separately from outstanding manual acceptance. Exact-source iOS simulator/macOS automated tests, implementation parity, normal staging web/API acceptance, schema checks, continuity and rollback requirements remain required. Signing, TestFlight and App Store distribution remain separate work. This policy does not assert that any pending test has passed.

## Photo viewer and action-row parity — November 4 follow-up

Shared iOS/macOS source removes the feed Photo badge, exposes reaction chips and a separate Comment action, and reuses ReactionPicker for legacy, Unicode and custom image reactions. ViewablePhoto is used by post attachments and standalone photo cards; its focused sheet supports pinch/magnification, pan, zoom buttons, reset, close and expiry dismissal. Web uses the same interaction model in a full-window dialog. Exact-source CI is required before release; device gesture acceptance and distribution remain pending under #49/#114.

## Unified activity headers

Feed photos and posts share ActivityAuthor on web and ActivityAuthorView on iOS/macOS: avatar, author, and a compact date/lock metadata line inside the card. Photos show their editable photo date; posts retain publication time. Standalone photos say “Shared photo” because visible grants do not necessarily describe every audience or album with access. Attached-post photos retain post audience context. No access policy changes. Native physical-device acceptance remains a follow-up under #49/#114.

## Connection limit

Web, API and shared iOS/macOS connection counters and capacity controls use 150 accepted connections, including family. Migration 072 enforces the same limit for both endpoints during normal acceptance and invitation verification, retaining locking, history preferences and existing connections. Group and album limits are unchanged. Exact-source native CI is required; device and distribution follow-ups remain under #49/#114.

## Signup guidance and Feed label — November 6

Web and shared iOS/macOS rename the chronological view button to Feed (Calendar remains the alternate view). Native LoginView now has a check-email state, one-hour expiry/login/setup guidance, address retention in view state, resend with cooldown and neutral eligibility copy, invitation-context validation and the corrected full-history disclosure. Both native targets use “Set up private sharing” and retain recovery-secret safeguards. Verification links use the canonical browser result screen; returning to native login still requires password and existing two-factor checks. No automatic cross-app session transfer is introduced. Inbox and physical-device handoff checks remain follow-ups under #27/#49/#114; exact-source native CI is required before production.

## Larger videos — November 6 implementation

Shared iOS/macOS source now includes file-backed movie selection, AVFoundation trim and 1080p/720p preparation, encrypted segment uploads with durable retry state, AVPlayer range loading, history manifest rewraps, and bounded archive segment export/import. Web uses the same AES-GCM manifest/AAD contract; `scripts/check-video-crypto.mjs` verifies both encryption directions. `SegmentedVideoTests` exercises preparation/audio preservation and integrity failures. Archive and upload tests cover browser reload, uncertain publication and damaged/missing pieces. Existing v1 media remains readable.

Exact-source iOS simulator and macOS build/tests passed before production activation for the frontend and both preserved API runtime sources. A CryptoKit Data slice indexing failure found during CI was corrected and covered by regression tests. [Release evidence](evidence/larger-videos-release-2026-11-06.md) links the passing jobs and live web/API acceptance. Native signing/distribution and physical-device performance checks remain follow-ups under #108; simulator and hosted-Mac results do not imply device or store acceptance.

## Native responsiveness — November 6

Work under #168 adds a foreground-only, bounded memory cache for selected presentation GETs (20 seconds, 32 MiB), single-flight concurrent reads, verified payload reuse (24 MiB) and decoded JPEG reuse (64 MiB), with JPEG validation/pixel decoding off the main actor. Authentication/bootstrap, audience snapshots, exports and video authorization/chunks are excluded. No cache files are written. Reads invalidate before/after writes, on session changes, backgrounding, memory pressure and explicit refresh. Cached content still checks its signed expiry; other-device changes may take up to 20 seconds to appear on a subsequent read.

Feed keeps its visible rows during refresh, retains its store across tab selection, publishes initial results progressively, and preserves loaded pages on warm returns. Pagination requires the existing Load more control instead of repeatedly fetching from the footer's appearance. Expiry-driven schedules replace whole-list one-second redraws. Session cookies reach Keychain only when changed. History sharing emits one feed invalidation per bounded pass. Both iOS and macOS share these implementations; automated and physical-device timing results are recorded in #168, separately from signed distribution.

Native responsiveness acceptance at `252021e`: [iOS CI](https://github.com/porchday/porchday/actions/runs/42278468400) passed 139 unit tests (4 explicit hosted/device skips), 2 UI tests, simulator launch and artifact capture. [macOS CI](https://github.com/porchday/porchday/actions/runs/42278468161) passed all 71 tests. Both include six cache/photo regressions. A local Swift 6 synthetic runner measured 25 concurrent plus 25 warm reads using one origin request, then a new request after invalidation. This measures request reuse, not device frame times. Merged in PR #169; a new signed native build is still required for installed users.

## Feed unread counts and system notifications

The shared SwiftUI client adds an authoritative unread-feed count, one-second foreground visibility acknowledgments, explicit mark-all, Feed tab/sidebar and Dock/icon badges, and Feed notification navigation. Visibility uses the actual viewport intersection and cancels when another tab or scene is active. Read writes preserve the recent content cache. Web uses the same authenticated receipt/read API and visibility rules. Notifications remain opt-in with generic previews; publication receipts exclude old history, own publications and adopted post attachments.

Design and release acceptance: [Feed notifications](../design/feed-notifications.md). Web/API production activation, local visibility/receipt tests and exact-source native CI passed. Signed iOS 239 and macOS 198 are available to the owner’s internal TestFlight group. [Release evidence](evidence/feed-notifications-release-2026-11-06.md) separates deployed sources, signed distribution and APNs provider configuration. Native push is enabled for opt-in; physical lock-screen delivery remains unverified. [#7](https://github.com/porchday/porchday/issues/7) retains physical lock-screen/Dock checks separately from automated parity and web/API deployment.

## Shared web shell

The Apple app entry point now hosts the web UI in one persistent WKWebView. Web features use their actual shared React implementations; the native layer handles OS integration. The prior Swift interface remains reachable for migration without exporting its Keychain keys to JavaScript. The [design](../design/shared-web-native-shell.md) covers exact-origin/frame restrictions, notification registration using the web session, native badge updates, external navigation, picker/download support and upgrade recovery.

Automated coverage: `WebShellTests.swift` validates URL/badge boundaries and retained web-view identity; default-launch UI coverage distinguishes the shell from the legacy native tab UI; `apps/web/test/native-shell.test.ts` verifies notification opt-in, invalid response rejection, logout cancellation, revoked-subscription behavior and badge/visibility bridging. Existing Swift tests continue to cover the migration fallback. These are not claims of measured physical-device speed or photo-library acceptance. Release and device verification remain tracked in #168/#49/#114/#7.

Shared-shell release evidence (November 6): source `5db45bc222d5d454bb4b7983348a34ab4a8645c5`, merged in [PR #172](https://github.com/porchday/porchday/pull/172). [iOS simulator checks](https://github.com/porchday/porchday/actions/runs/42344635063), [macOS checks](https://github.com/porchday/porchday/actions/runs/42344635044) and [web checks](https://github.com/porchday/porchday/actions/runs/42344635015) passed. Production frontend version `7198e0b9-523d-4dd6-9c98-39e432bc9d34` passed authenticated continuity, retained/fresh browser checks and post-activation monitoring. The backend/schema were unchanged. Signed distribution and actual device acceptance remain separately recorded in #49/#114/#168/#7.

Alternate iPhone audio tracks (#174): the shared web preparation path selects a compatible AAC track from source recordings with alternate spatial audio and retains strict single-track output validation. iOS/macOS web shells receive the same implementation without a new native binary. The optional previous Swift interface retains its older preparation limits; it is not the default interface. Original-device recording verification remains pending.

## Saving navigation feedback

The shared web shell measures the mobile navigation dock and positions saving status above it, including safe-area padding and text/layout changes. Mobile and desktop primary navigation expose `aria-disabled` and dim while the existing save guard blocks route changes; logout is disabled too. iOS and macOS use this same React UI. Failed and completed saves release the guard. Physical device layout acceptance is tracked in #177; automated source checks are separate from signed build availability.

## Push settings feedback

Both current Apple shells use the shared privacy settings UI: enrollment is checked for this member/device/server session rather than inferred from the account-wide preference. Checking never prompts or enrolls. The enable action shows explicit progress, then persistent confirmation; setup errors and success are adjacent to the control. Browser permission and subscription are checked where supported, with blocked/Home Screen guidance. Native registration reflects server enrollment; device notification settings still control permission and actual delivery. Physical APNs/Web Push receipt remains tracked in #7; synthetic bridge UI tests are not device delivery evidence.

## Full-video preparation and optional thumbnails

The current iOS/macOS web shells share the fixed preparation UI: no Start/End controls, no crop, full duration/framing, explicit over-10-minute rejection, and “Finishing video…” after conversion. The shared web implementation decodes an optional thumbnail directly from the prepared file with bounded waiting; thumbnail failure does not discard validated media. Cancellation and H.264/AAC validation still apply. Legacy Swift source also removes trimming and exports the full duration; its changed controls require a future signed binary, while current default shells receive the web fix immediately. Exact-source native CI checks this source; original iPhone/device verification remains #174.

## Direct videos and 10 GB storage

The default iOS and macOS shells use the same Share → Photos & videos uploader, resumable encrypted outbox, owner-verified video playback, album grants and portability implementation as the PWA. Videos can be published without a post, preserving dates, captions, tags, comments/reactions and audiences. Total account media storage is 10,000,000,000 bytes; the 1 GiB source, 250 MiB prepared and 10-minute per-video limits remain unchanged. No native bridge changes or new signed binary are needed for the default shells. The optional Previous app remains a migration fallback and does not implement direct segmented-video creation.

[#181](https://github.com/porchday/porchday/issues/181) tracks API/browser acceptance, exact-source native CI and remaining physical Photos-library/upload/playback verification. Automated checks are distinct from installed-device verification and TestFlight availability. [Design](../design/direct-videos-and-storage.md).

Direct-video release acceptance (November 7): [release evidence](evidence/direct-videos-release-2026-11-07.md) records passing exact-source frontend/API native CI, staged and production encrypted upload/playback/export/revocation checks, and final monitoring. Default shells receive the hosted UI update; signed binary availability and physical device acceptance remain separately recorded.

### Unified media selection and capture dates

The shared UI uses one Add photos/videos file input with multiple mixed-media selection. WebKit supplies the native iOS Photos picker, without a replacement grid. Photos read original embedded creation dates before metadata normalization; missing dates require an explicit choice rather than silently becoming today. This works in existing web-shell builds. macOS adds an embedded Share extension and local app-group inbox; a new signed build is required for that entry point. It imports into the same encrypted Share draft, never automatically publishes. Automated tests and physical picker/share-menu acceptance are separate; #183 tracks both. [Design](../design/unified-media-picker.md).

Unified media release delivered November 8: [release evidence](evidence/unified-media-picker-release-2026-11-08.md) records live staging/production, passing exact-source automated iOS/macOS checks, and signed macOS TestFlight build 236. iOS build 247 receives the web UI update without a new binary. Physical picker and Photos share-menu acceptance remains #183.


## Pending encryption setup

November 8, #185: the default iOS and macOS web shells use the same post composer and author-side encrypted catch-up as web/PWA. Social posts and attachments include every ready eligible device; pending direct connections retain publication eligibility tied to the existing connection. This is not a plaintext queue or a read grant. Current eligibility, exact device fingerprints, epoch, expiry, and history checks remain. Catch-up needs the author’s unlocked app after recipient setup. The legacy Swift vault and history preparer use the same scoped pending-member policy; other album/photo snapshots still require their previous checks. Exact-source automated native CI and deployment evidence are required; physical checks are not claimed.


## Share draft autosave

November 8, #187: default iOS and macOS shells use the same persistent Share composer and encrypted IndexedDB draft store as web/PWA. Text, media and sharing choices survive app-tab navigation and reload after unlocking. Storage failures keep the in-memory draft and show an explicit retry; publication/discard clear saved state. The status is inline and does not disable navigation. The app-update action allows a fully saved draft to reload. No new native bridge or binary is required. [Design and automated verification scope](../design/post-draft-autosave.md). Exact-source iOS/macOS CI remains required; physical-device storage eviction and app termination timing are not claimed verified. The optional previous Swift UI remains a migration fallback.

Draft autosave released November 8: [release evidence](evidence/post-draft-release-2026-11-08.md) records deployed UI recovery/publishing checks and passing exact-source iOS/macOS CI. Existing default shells receive the update; physical storage/termination acceptance remains #49/#114.

## Recovered-device access updates

November 8 follow-up, #22/#124: default iOS/macOS shells skip redundant own-device history copies when recovered keys cover the original post/photo and attachments. Genuine peer access updates continue with unchanged server policy. Persistent background catch-up permits member-tab navigation while unload/signout and foreground saves remain protected. Status text describes encrypted access updates rather than reposting. Desktop sidebar omits More; mobile More keeps plain destination links. [Design](../design/recovered-device-history.md). The optional previous Swift UI remains unchanged. Exact-source native automated checks are required; physical new-install verification remains #49/#114.

The rounded native Mac icon (#15) changes AppIcon PNGs generated from the existing corn SVG. It requires a new signed Mac build; web deployment alone does not change installed native icons. Distribution evidence must identify the actual available build.

## Quiet automatic updates

The default iOS/macOS WKWebView shells use the same public-shell build checks and safe reload policy as the PWA, including when service workers are unavailable. Routine update and successful background-access notices are removed. Saved encrypted Share drafts restore; unsaved forms, saves/uploads, dialogs and media playback defer reloading. Failed/limited-functionality notices remain actionable. See [design](../design/automatic-updates.md) and #190. Signed binary installation still follows TestFlight/App Store settings. Exact-source native simulator/macOS checks are required; physical foreground/resume behavior remains unverified under #49/#114.

## Settings organization

The default iOS/macOS shared web shells show wrapping Settings navigation, a distinct Notifications settings tab, and Time zone under My profile. Existing notification preferences, push bridges and timezone storage are unchanged. The same web layout is used on mobile and desktop; exact-source native builds/tests remain required. Physical-device layout follow-up stays in #49/#114; owner navigation follow-up is tracked in #124.

## Notification previews and tap handling

November 8 follow-up (#7): Web Push and APNs show a validated author handle and post/media activity type after the existing delivery-time access check. Encrypted text, captions and media remain absent. Shared Settings copy reflects this disclosure. Native iOS/macOS callbacks use an explicit nonisolated completion-handler boundary, queue navigation on MainActor, ignore dismissal/custom actions, and retain destinations before the web shell mounts. Production taps no longer initialize the legacy native notification model. Payload-free OSLog breadcrumbs support crash investigation.

The owner reported an iOS TestFlight crash after tapping a notification. App Store Connect returned no submitted crash diagnostics at investigation time; root cause remains unconfirmed. Automated background-callback ordering, dismissal and malformed-payload checks are included in both native test targets; real-device crash reproduction and device acceptance remain pending in #7. Do not equate callback hardening with a verified crash fix.

[Release evidence](evidence/notification-previews-release-2026-11-08.md): staging and production checks pass; iOS 304 and macOS 267 are processed and available in the existing TestFlight group. This verifies distribution, not physical-device notification delivery or crash resolution.

## Automatic access-update retries

The default iOS/macOS shared web shells use the same bounded, automatic access-update worker as the PWA. No new native binary or bridge is needed. Foreground/online checks resume interrupted work; per-item capped backoff replaces manual retry. Unknown writes are reconciled before identical-byte resubmission, and current server audience checks remain unchanged. Exact-source native CI is required; physical suspend/resume acceptance remains #49/#114 and member-specific history confirmation remains #22.

[Automatic access recovery release evidence](evidence/automatic-access-recovery-release-2026-11-08.md): the shared client is live in staging and production, exact-source iOS/macOS CI passes, and hosted synthetic failures recover without manual retry. No new signed binary is required.

## Detailed diagnostic recordings

Issue #196 uses the shared web UI and IndexedDB collector inside the iOS and
macOS thin shells. Both receive identical consent controls, capture exclusions,
recording indicator, retries and timeline without a native bridge change. Native
OS crash reports and background execution while the app is suspended are not
provided by this collector. Browser tests cover consent, account isolation and
offline outbox recovery; installed-device verification remains pending. This
entry is an implementation audit, not evidence of a new binary or production
deployment.


## Encrypted notification content previews

The shared composer prepares a signed, encrypted 240-character excerpt/caption and optional bounded JPEG. Each enrolled push device has a separate notification-only key. iOS and macOS embed a notification service extension which retrieves authorized ciphertext, verifies the pinned author key/signature, decrypts using CryptoKit and attaches the thumbnail. Main account/recovery keys never enter the extension. The PWA service worker uses its own nonextractable IndexedDB key. Unknown/unpinned authors, old binaries, unavailable keys, stale access, deadlines and invalid payloads fall back to generic alerts.

Shared Settings provides a per-device preview toggle; system notification settings control lock-screen visibility. Sign-out and opt-out clear local preview keys. Notification taps use allowlisted post/photo destinations. Native signing must include the new extension bundle and shared notification Keychain group. A web deployment cannot add this extension to an installed old binary.

Automated validation: `NotificationPreviewTests` consumes a synthetic WebCrypto/OpenPGP fixture on both Apple platforms; API feed-read tests exercise capability expiry, mute, revoked devices/session and revision checks. Exact-source native CI and production evidence are recorded during release, not assumed here. Physical lock-screen, attachment and tap acceptance remains pending under #7/#49/#114.


## Reaction attribution

The shared web shell uses the same ReactionChips component for post, comment and photo reaction details on iOS and macOS. Long-press opens the list on touch; right-click and View reactions provide desktop and keyboard access. Normal clicks still toggle reactions. Photo lists retain pagination. No native bridge or binary change is required. Chromium/WebKit gesture regression covers inspection without mutation and scroll cancellation; physical iOS/macOS acceptance remains tracked in #201. Production deployment and exact-source iOS/macOS CI passed; see [release evidence](evidence/reaction-access-release-2026-11-09.md).


## Photo history pending keys

Original social-photo access refresh now permits pending-key members while requiring every currently eligible ready device; server history policy continues to control later catch-up. Album refresh behavior is unchanged. Shared iOS/macOS shells use the same worker, including page draining and silent automatic retries. No native bridge change is needed. Exact-source iOS/macOS CI and production deployment passed; [release evidence](evidence/reaction-access-release-2026-11-09.md). Member-specific acceptance remains #22.


## Clickable post links

Shared post text renders HTTP/HTTPS and www links as safe React anchors while preserving plain text and punctuation. Browser links use a separate tab with noopener/noreferrer. Existing WebShell navigation delegates open external URLs using UIApplication/NSWorkspace on iOS/macOS and keep the Porchday web view in place. No bridge or native binary change is needed. Chromium/WebKit link activation tests and tokenizer tests pass, as do exact-source iOS/macOS CI and hosted staging/production link activation. See [release evidence](evidence/clickable-post-links-release-2026-11-09.md). Physical external-browser handoff remains a follow-up in #203.


## Post deletion feedback

The shared PostCard used by web, PWA, iOS and macOS now shows Deleting post immediately after confirmation, suppresses duplicate submissions, and replaces the post with Post deleted on server confirmation independently of parent refresh. A failed request restores content with an actionable error above the post. The state is scoped to the post identity. Mobile Chromium/WebKit browser tests cover cancellation, delayed response, failure/retry, success with stale parent data and identity reuse. No native bridge change is required. Exact-source native CI and hosted staging/production acceptance passed; physical-device acceptance remains pending in #205. See [release evidence](evidence/share-feedback-release-2026-11-09.md).


## Composer footer and confirmed post handoff

Share, smaller Discard draft and local draft status are grouped in the bottom footer after media guidance and audience controls. Video/storage guidance is collapsed by default and the attachment subsection heading is smaller. Restore/save retry controls remain outside the disabled draft fieldset. Shared iOS/macOS shells use the same UI without a bridge change.

After a post is confirmed, the Share tab opens Feed with that post immediately rendered from the author's in-memory confirmed row/content. It does not wait for the feed read or decryption round trip. Matching server rows reconcile without duplication; the temporary row is account-scoped, cleared on logout and respects expiry. Failed publication stays in Share with the draft intact. Tests exercise a deliberately held feed response, reconciliation, failed publication and encrypted draft recovery in Chromium and WebKit. Exact-source native CI and hosted staging/production verification passed; physical verification remains pending in #207. See [release evidence](evidence/share-feedback-release-2026-11-09.md).

## App-switcher background (#208)

The shared native iOS/macOS privacy cover follows the web UI's selected opaque background color (Autumn, Clean or generated pattern palette). A main-frame-only script observes appearance application; the existing exact-origin bridge accepts only six-digit hex colors. Only that color is cached locally for relaunch, with Autumn as the default. The cover remains opaque and its label chooses a contrasting foreground; no page screenshot or member content crosses the bridge. This is native-only and requires an updated signed app. Exact-source iOS/macOS tests and signing passed; iOS 362 and macOS 345 are available in internal TestFlight. Physical-device app-switcher verification remains pending in #208. See [release evidence](evidence/app-switcher-appearance-2026-11-09.md).

## Composer timer placement (#207)

The shared web/PWA/iOS/macOS composer places the expiration selector in the bottom action area with Share, below media and audience controls. Its preset and custom inputs remain disabled while publishing, importing or restoring a draft. The informational paragraph about people still setting up sharing is removed; sharing behavior is unchanged. No native bridge or signed binary change is needed. Hosted staging/production acceptance and exact-source native CI passed. See [release evidence](evidence/composer-timer-footer-2026-11-09.md). Physical-device acceptance remains pending in #207.

## Causal observability

The shared web implementation records consented network, encryption/decryption and media decoding spans in the existing persistent iOS/macOS WKWebView. Both shells receive the same tracing headers and investigation UI; no new native bridge or permission is added. Recording remains opt-in and has existing stop/expiry/delete controls. Operational API/edge/database/storage/job traces contain no decrypted member content. Native OS photo-picker/decoder internals and provider internals are not instrumented by this change. Exact-source automated iOS/macOS checks are required for the release; physical-device correlation acceptance remains pending under #49/#114 and observability #12 until actually performed.

## Recipient rejoin invitation repair (#213)

The shared API permits a replacement invitation after a verified recipient has deleted their identity, without bypassing live-account checks or replacement cooldowns. This applies equally to the web/PWA and iOS/macOS shells; no native binary changes are required. Exact-source iOS and macOS CI passed before production. Hosted staging/production invitation checks passed; the reported recipient completed creation of an active, verified new account. Physical-device feature acceptance remains separate and unverified. [Release evidence](evidence/rejoin-invitation-release-2026-11-09.md).

## Stable photo scrolling and memory cache

November 9, #168: the default iOS/macOS persistent WKWebView shells use the same `CachedEncryptedPhoto` implementation as the web app. Signed photo dimensions reserve the frame before download/decode, captions stay mounted, equivalent record refreshes preserve the image, and only a 400px window around the viewport retains mounted photos. A 48 MiB, 96-entry memory-only LRU budget includes blob bytes, identities and estimated decoded pixels, with proactive expiry cleanup; nearby work is limited to three simultaneous loads with visible work prioritized. Cache reuse first performs an authenticated HEAD request through the existing media authorization route; misses perform an authenticated GET. No disk cache or permission cache is added. Expiry, writes affecting access/content, account/key changes, backgrounding and logout invalidate or remove photos, including late completions.

Chromium/WebKit mobile and desktop regression exercises delayed decoding without moving the reading anchor, stable DOM identity, warm scroll without byte downloads, denial, account changes and expiry. Cache tests cover concurrent coalescing, budgets, eviction and late invalidation. Exact-source iOS simulator and macOS checks are required before production. Physical iPhone/Mac scrolling and memory-pressure acceptance remain under #168/#49/#114; no device performance measurement or new native binary is claimed. The optional previous Swift interface retains its existing native cache implementation.

Stable-photo release follow-up: exact-source iOS simulator and macOS gates passed, and the shared UI is live in staging and production. Hosted encrypted-photo warm-scroll/access checks passed in both environments. [Release evidence](evidence/photo-scroll-cache-release-2026-11-09.md) records the deployed source and versions; physical-device scrolling remains unverified under #168/#49/#114.


## Log-driven performance reductions

The shared iOS/macOS WKWebView receives the same viewport-deferred photo conversation reads and session-memory notification enrollment receipts as web/PWA. Notification trust pins still refresh each minute; acknowledged unchanged server registrations refresh every 15 minutes, with immediate registration for subscription/generation changes and push configuration events. No delivery authorization is cached. Backend fenced journal preparation overlaps two immutable writes, drains both outcomes and admits SQL work only after both succeed. Native bridge contracts and signatures are unchanged. Exact-source simulator/macOS checks are required before release; physical-device latency remains unverified under #9/#168/#49/#114.

Performance release follow-up: exact-source iOS simulator/macOS checks and hosted staging/production acceptance passed. [Release evidence](evidence/performance-top-three-release-2026-11-09.md) records sources, versions and timing results. Physical-device latency remains unverified.


## Idle photo cache invalidation

November 10, #168: the shared web/PWA and default persistent iOS/macOS WKWebView use the same scoped photo invalidation. Background media reservations/uploads/cleanup invalidate only the referenced media; post/photo history refresh invalidates its signed parent. Unknown parent ownership, broad access mutations, logout, account/key changes and access denial remain conservative. Unrelated mounted images retain their object URL even while diagnostics recording captures/uploads events. Targeted invalidation rejects late results without discarding a replacement load. Browser checks exercise diagnostics off/on, affected-parent reload, denial, expiry and account changes. Exact-source iOS/macOS automated checks are required before production. Physical-device acceptance remains unverified under #168/#49/#114; no native bridge change or new signed distribution is required.

Idle-photo release follow-up: exact-source iOS simulator/macOS and hosted staging/production acceptance passed. [Release evidence](evidence/idle-photo-flash-release-2026-11-10.md) records versions and checks. Physical-device idle-viewing confirmation remains unverified.

## Hidden builder navigation

Builder chat and Feature additions are temporarily absent from the shared web More menu and desktop sidebar, and from the SwiftUI iOS/macOS More menu and macOS sidebar. Their routes, screens, APIs and stored data remain intact. The default native hosted shells share the web navigation; the alternate SwiftUI navigation is updated too. Menu-only availability probes were removed. Exact-source native CI is required for production; physical-device confirmation and signed distribution remain separately unverified. Tracked in #29 and #44.

Hidden-builder navigation release: exact-source iOS/macOS and hosted staging/production checks passed; [release evidence](evidence/hidden-builder-navigation-2026-11-10.md). Physical-device and signed-distribution status remain as documented.

## Photo scrolling runway

November 10, #168: the production iOS/macOS entrypoint is WebShellRoot (the previous SwiftUI app is debug-only). Both native shells therefore share the web photo runway: six viewport heights of prefetch, a twenty-height opened-photo retention range, and image display surfaces within two heights. The memory-only decrypted JPEG cache holds up to 128 MiB with FIFO eviction and no age or entry-count limit; decoded image surfaces are separate and released outside the display region. Post details, album covers, photo-calendar metadata and feed pagination fetch early enough to supply that runway. Three speculative loads leave a fourth slot for visible work. Background/foreground preserves session JPEGs but cancels old pending results and reauthorizes new views; account/key changes, logout, local access mutations and signed expiry still invalidate. No disk persistence, video policy or native bridge change. Exact-source iOS/macOS CI gates production; physical scrolling, background/resume and memory-pressure acceptance remain #168/#49/#114.

Photo-runway release: exact-source native and hosted checks passed; [release evidence](evidence/photo-scroll-runway-2026-11-10.md). Physical memory/scrolling/background checks remain unverified.


## Native video service-worker capability

The owner reported PWA video success and TestFlight failure with “Try the native app.” The shared player requires navigator.serviceWorker; WebShell did not enable app-bound navigation or declare WKAppBoundDomains. The shared bundle declares the fixed production/staging hosts; iOS enables app-bound navigation before constructing WKWebView. macOS ignores this iOS-specific flag and already exposes service workers. The actual capability regression runs on both platforms. Exact-origin bridge/navigation checks remain unchanged. Local codec views remain isolated and do not opt into remote navigation.

The regression checks both the packaged domain list and actual service-worker/bridge exposure in a trusted inline WKWebView document. Native simulator/macOS tests passed, including the actual capability regression. iOS 424 and macOS 410 are verified in internal TestFlight; this is not an installed-device playback claim. See [release evidence](evidence/native-video-service-workers-2026-11-11.md). The web source error now distinguishes an outdated native shell from an unsupported browser; this wording is now deployed to staging and production; see [web release evidence](evidence/native-video-web-release-2026-11-11.md). Existing TestFlight binaries require an update. Track distribution/playback in #49 and #114.

## Typed handles and multiple person selection

The default iOS/macOS WKWebView shells and PWA share typed @handle resolution, encrypted stable person tags, linked rendering and an accessible checkbox picker that remains open for multiple selections. Posts, post edits, photo/video captions, comments/replies and independent-photo comments use the same implementation. Resolution is restricted to self and existing connections; tags do not alter audiences or recipients. Existing manually selected tags remain readable and are independent of typed references. Unknown handles remain text; emails, URLs and escaped handles are not tagged. Removing a typed reference removes its generated tag on save. Existing stored identities take precedence over reassigned handles. Child profiles remain explicitly selected, not typed account mentions. No bridge or signed-binary change is needed.

Exact-source iOS simulator/macOS CI is required before production activation. Physical-device input, keyboard and scrolling acceptance remains pending under #125; browser checks do not stand in for those checks. Mention-specific notifications are not added by this change: existing audience-scoped post/comment notifications remain in place under #7.

Typed handle release acceptance (November 11): [release evidence](evidence/typed-mentions-release-2026-11-11.md) records passing exact-source web/iOS/macOS CI and staging/production encrypted typed-tag checks. Both default native shells receive the shared UI without a new signed binary. Physical input acceptance remains pending.

## Incident notification deduplication

The November 12 change affects the independent operator monitor and GitHub backup only. Application APIs, encrypted content, social notifications and default iOS/macOS shell behavior are unchanged. Existing shared native implementations remain at parity. Exact-source iOS simulator and macOS CI still gate production monitor installation. No signed native binary or hosted app deployment is required; physical app verification statuses remain unchanged.

Incident notification release acceptance (November 12): [evidence](evidence/incident-notification-noise-2026-11-12.md) records passing exact-source iOS/macOS checks and production monitor installation. Application/native behavior and signed binary availability remain unchanged.


## Recovery setup verification

[#228](https://github.com/porchday/porchday/issues/228): the shared web shells and legacy shared Swift screens now require a local restore rehearsal during first-key setup and expose a read-only Account settings check. Both check historical device keys and the recovery authorization key without enrolling a device or storing the supplied secret. `recovery-check.test.ts`, `recovery-check-browser.test.ts` and `CryptoVaultAccessTests.testRecoveryCheckIsReadOnlyAndRequiresRecoveryAuthority` cover these boundaries. Native automated execution and physical-device acceptance are pending; this is source implementation, not a signed-binary or production release. Passkey, contact and trusted-device transfer additions remain open in #228.


## Member-controlled recovery options

Candidate #228 / PR #229 implements passkey PRF recovery, two-of-three accepted contacts and explicitly approved QR/manual pairing in the production shared web shells for both iOS and macOS. Existing members remain exempt from mandatory setup. Both native targets add webcredentials associated domains (signed macOS target) and camera permission scoped to the trusted main frame. The native Go/Swift readers support the new recovery-public-key-wrapped paired backup format. `TestRecoveryBackupJavaScriptToNative` exercises real browser-format ciphertext and rejection boundaries. Chromium/WebKit pairing tests verify history access and original-kit compatibility; virtual-authenticator tests verify PRF recovery.

Exact-source iOS simulator and macOS build/test results must be recorded before deployment. New entitlements/camera behavior require a newly signed native build; existing binaries receive shared recovery UI but cannot be assumed to support every passkey/camera path. Manual code entry and QR-image fallback are available. Physical provider, camera, installed-binary and hosted-native checks remain pending under #228, #49 and #114; no physical test is represented as passed.

## Logout and revocation latency

The November 12 change adds fixed server phase spans for independent denial
publication and exact SQL cleanup, and separates external synthetic operation
deadlines. iOS, macOS and web use the same authenticated sign-out endpoint and
retain the same cookie clearing, local-key cleanup and rejected-old-session
contract. No native implementation or distributed binary change is required.
Exact-source iOS simulator and macOS automated checks remain release gates;
physical-device behavior is not asserted from these server/monitor checks.
See [logout latency acceptance](logout-latency.md) and issue #55.

Logout release acceptance (November 12): exact runtime `0d7966c` passed iOS
simulator and macOS checks before production activation; exact monitor source
`aa49644` passed both as well. Shared sign-out semantics remain implemented in
both native shells. [Release evidence](evidence/logout-latency-release-2026-11-12.md)
records production verification separately from unperformed physical-device timing.
No new signed installer or TestFlight build was distributed for this server fix.

Existing-member access regression: `recovery-existing-member-browser.test.ts` exercises remembered-key unlock, original-secret restore and reload in Chromium and WebKit while the new recovery endpoint returns 503. Old encrypted content remains readable and the mandatory gate stays absent. The API migration fixture also enrolls a previously keyless, pre-migration member and verifies that enrollment does not retroactively require a second method. These synthetic checks do not claim to decrypt real members’ backups.

Recovery release acceptance (November 12): exact-source iOS simulator and macOS tests passed for a56aa104. Hosted staging and production old-key, passkey, pairing and contact recovery checks passed. [Release evidence](evidence/member-recovery-release-2026-11-12.md) records pending physical-provider/native acceptance and signed distribution separately. No new signed native binary is claimed.

## Signup and action-feedback clarity (#228, November 14)

The shared web/PWA/iOS/macOS shell walks new members through saving a recovery note and adding one spare key. Passkey creation explains its private-content recovery purpose, offers another device as an alternative, and shows Continue only when the API confirms the prerequisites. Existing-member exemptions and server authorization remain unchanged. Login, two-step sign-in and recovery action results appear beside their controls and are announced to assistive technology. The alternate Swift login/setup copy also distinguishes login from private-content recovery. Exact-source native checks are required before any production release; these source changes are not a claim of new signed distribution or physical-provider verification.

November 14 release verification: PR #233 is deployed to web/API production and staging. Exact-source iOS simulator and macOS build/tests passed; hosted shared-shell, first-time setup, existing-key outage, passkey, pairing and contact-recovery acceptance passed. See [release evidence](evidence/signup-clarity-release-2026-11-14.md). No new signed native binary was distributed; physical provider, camera and installed-native checks remain pending under #228, #49 and #114.

## Feed photo swipe navigation

November 14, #235: default iOS and macOS persistent WKWebView shells share the same full-size photo gallery as the web/PWA. At base zoom, horizontal pointer/touch swipes move through post photos and then subsequent photo-containing feed items in displayed/filter order; reverse swipes go backward. The gallery loads further feed pages on demand, skips videos/text-only items, exposes previous/next buttons and keyboard arrows, and preserves pinch zoom and zoomed-in pan. Signed metadata/byte validation, authorization checks, expiry, scoped invalidation and memory-only blob cleanup remain in the shared implementation. Browser tests cover Chromium/WebKit geometry/gestures, real touch events, feed integration and revoked/expired access. Existing legacy Swift fallback screens are not the default shell and do not establish this acceptance. No bridge or new signed binary is required for default shells. Exact-source iOS simulator and macOS CI passed for `60ed29b841d1dbf27a454386c71cb1e4700e97e6`, and staging/production hosted encrypted-photo acceptance passed. Physical-device gesture acceptance remains pending under #235, #49 and #114. [Release evidence](evidence/feed-photo-swipes-release-2026-11-14.md).

## Inline recovery identity confirmation

November 15, #228: default iOS and macOS persistent WKWebView shells use the same inline recovery password confirmation as the web/PWA. An expired 15-minute authentication window renders a password form beside the recovery action; enabled two-factor authentication also requires an authenticator code. A successful confirmation resumes the action without replacing the login session, navigating away or clearing local recovery input. A signed, HttpOnly, short-lived confirmation is bound to the current member/session and used only for key-backup/device recovery endpoints; existing session validation and revocation remain mandatory. No bridge or signed-binary change is needed. Exact-source iOS simulator/macOS CI and hosted staging/production checks passed for revision `d8c8d7a38b2dc806b8fa6746bd061eeda8b1f0d7`. Physical-device keyboard/autofill acceptance remains pending under #228, #49 and #114. [Release evidence](evidence/inline-recovery-confirmation-2026-11-15.md).

## Health-check transport and storage resilience — November 15

This backend/monitor change uses fresh bounded storage reads for session-denial and cleanup-health authority. Both default iOS/macOS WKWebView shells and legacy native clients use the same API authorization/denial paths; no client-only capability or schema change is introduced. Missing/malformed authority and exhausted deadlines remain fail-closed. Logout publication is never replayed. The external Mac monitor fails over only before TLS supplies a socket for an HTTP request, with normal certificate verification. Its alerts distinguish actual failures from skipped dependent checks.

Exact-source iOS simulator and macOS CI passed for both API candidates and the independent monitor before activation/installation. Staging and production continuity and revoked-session denial passed; see [release evidence](evidence/health-alert-forensics-2026-11-15.md). Physical-device latency and sustained availability remain pending under #55/#8/#42; no new signed native distribution or measured 99.99% tail is claimed.

## Stale multi-step privacy admission recovery — November 16

Both default iOS/macOS shells and legacy native API consumers share the same privacy read guard. Once a multi-step intent crosses the existing two-minute stale cutoff, recovery uses its existing exclusive SQL seal to close admission, then checkpoints and independently proves the terminal marker before retiring the intent. In-flight SQL transactions retain their shared locks; later entry is rejected. Auth transaction recovery and the read cutoff are unchanged. No UI, native bridge, schema or signed binary changes are introduced. Exact-source iOS/macOS and full CI, staging and production continuity are required before activation. Device timing and sustained availability remain pending in #55/#8/#42.

## Private operator health dashboard — November 16

The default iOS and macOS WKWebView shells render the same responsive `/staff/health` page and trace links as the browser. The operator surface requires Cloudflare Access plus a current builder staff role; member sign-in and encryption keys do not grant access. Native navigation retains its existing same-origin policy; physical-device Access redirects are not claimed verified. No native bridge or member capability changes are needed; legacy native clients can use the existing authenticated web operator surface. The existing API privacy guard still applies; a guard failure makes the dashboard unavailable rather than bypassing revocation protection. Readiness, stale/unknown evidence, sampling limits and disconnected external monitor coverage use the same shared implementation. Exact-source iOS simulator/macOS tests and browser desktop/mobile acceptance are required before production. Physical-device Access sign-in remains follow-up under #12/#49; no new signed native binary is claimed.

## Operator dashboard service data path — November 16

The shared iOS/macOS/web dashboard now reads readiness in-process and monitor status through an environment-specific Cloudflare service binding. This corrects the same-zone public-fetch path observed returning unknown in staging. No client behavior, native bridge, permissions or member data path changes. Re-run exact-source platform checks for this candidate; earlier candidate checks are not substituted. Hosted authenticated diagnostics and physical-device Access verification remain separately recorded.

## Dashboard Workers runtime compatibility — November 16

Monitor status requests use manual redirects with explicit rejection because workerd does not implement redirect error mode. A real workerd service-binding regression now verifies successful JSON and refused redirects in CI. Shared iOS/macOS UI and client behavior are unchanged. Exact-source native CI is required again for this corrected API candidate; no earlier build or physical-device check is substituted.

## Actionable health notifications — November 23

Operator-monitor policy only: iOS/macOS shells, legacy native consumers, API privacy guards and session revocation behavior are unchanged. All probe outcomes remain in append-only diagnostics. Service HTTP failures retain two-observation confirmation; a successful logout followed by accepted old-cookie access alerts immediately. Single-vantage transport failures require 120 seconds, monitor-only failures 600 seconds. Responder faults are separately labeled and coalesced with an already open incident. GitHub cadence gaps remain explicit coverage telemetry rather than recurring application downtime/recovery pairs. Full and exact-source native CI are required before installing this production monitor; no signed binary distribution or physical-device verification is claimed.

November 23 installation verified exact source `d5c5b23cede6e8f017ecefe03cd7e76e5b049540` with the maintained native parity gate, iOS simulator/interoperability/launch checks and macOS build/contract checks. [Release evidence](evidence/actionable-health-alerts-2026-11-23.md). No signed native distribution or physical-device acceptance is claimed.

## Agent-first incident review — November 23

This candidate changes operator monitoring, capability-protected monitor inboxes, responder dispatch and notification eligibility only. Shared iOS/macOS/member APIs, encryption, logout enforcement and native permissions are unchanged. The native matrix remains implemented with its existing physical-device follow-ups. Exact-source full CI, iOS simulator/interoperability/launch and macOS build/contract checks are required before production activation. Production/staging monitoring differences (including staging's bounded status-reader retry) are preserved; no signed binary release is claimed.


## Incident review readback

November 27 operator-only audit: completed incident review readback now fetches exact-turn messages when the daemon returns `itemsView: notLoaded` with an empty items array. No app/API, native capability, permission or distribution behavior changes. Existing native implementation and physical-device follow-up statuses remain unchanged; exact-source iOS/macOS CI still gates installation.

## Seasonal themes — November 30

Christmas, Hanukkah and Winter are available in Background controls and encrypted profile colors. The release iOS/macOS apps use the same hosted UI in persistent WKWebViews, including local preference storage, the profile editor, standard-theme override and bundled SVG tiles. The existing ShellAppearance bridge already accepts their opaque background colors. No native bridge or signed binary changes are needed. Exact-source iOS/macOS CI is required before activation; physical-device visual acceptance remains a follow-up under #248.

The seasonal release also gives the shared corn icon a white mark on winter slate blue with dense, evenly scattered snowflakes in two sizes (the smaller is 20% smaller), regenerating browser/PWA, iOS and macOS icon assets from the existing vector. Signed native app icon distribution requires a later native binary; web/PWA icon delivery is part of this deployment.

Seasonal release verification: exact-source iOS simulator and macOS CI passed for `06e64a4`; shared hosted themes and the web/PWA icon are deployed. See [November 30 release evidence](evidence/seasonal-release-2026-11-30.md). Physical-device visual acceptance and signed native icon distribution remain pending.

### Full seasonal palettes — November 30

Owner follow-up expands Christmas, Hanukkah and Winter from wallpaper choices to complete light/dark palettes. The shared hosted UI provides identical responsive surfaces, controls, wordmarks and CSS-masked corn marks on iOS and macOS. The existing appearance bridge receives the selected opaque root background; no new bridge command is needed. Browser theme-color updates on both background and color-scheme changes. The prepaint script restores the seasonal choice before rendering. Native app icon artwork is unchanged from the snowy source catalogs.

Automated Chromium/WebKit checks exercise all 12 theme × scheme × width combinations on synthetic member and login screens, including branding contrast, overflow, reload and cross-tab synchronization. Exact-source iOS simulator and macOS CI remain production gates. Physical-device appearance remains needs verification under #248; no new signed binary distribution is claimed.

Full-palette release verification: source `5e4d6ae` passed exact-source iOS simulator/macOS CI and is deployed. [Evidence](evidence/seasonal-palettes-2026-11-30.md) records Chromium/WebKit and hosted light/dark/mobile/desktop checks. Physical-device visual acceptance remains pending.

### Seasonal keyboard focus contrast — November 30

Live review found the keyboard skip link reused the text-ink token as its background, making its white label unreadable in dark palettes. It now uses an explicitly paired solid background and white label, shared by iOS/macOS hosted UI. The Chromium/WebKit regression focuses the real link on every theme/scheme/viewport combination and checks at least 4.5:1 contrast. No native bridge or binary change is needed; exact-source native CI remains required, and physical keyboard/device acceptance remains a follow-up under #248.

Keyboard contrast follow-up verified: source `7e19e84` passed exact-source web/iOS/macOS CI, staging, and production checks, including focused-link contrast in all 12 hosted combinations. [Release evidence](evidence/seasonal-palettes-2026-11-30.md). Physical-device acceptance remains pending.

### Unified theme picker — November 30

December 28 candidate: the shared hosted UI moves Colors and Theme from global footers into Settings → My profile → Display, using the existing preference stores and native appearance observer. Both native shells receive this shared UI change; no bridge changes are needed. Local web typecheck and visual verification passed; exact-source native CI and hosted deployment for this candidate remain pending. Tracked in #248 and PR #261.

The shared iOS/macOS hosted UI uses one footer Theme picker: Clean is permanently available alongside the curated Christmas, Hanukkah and Winter set. Clean has neutral light/dark surfaces and branding. Retired browser choices fall back to Clean without rewriting stored data. Personal wallpaper, colors, heading style, section order and wall-background controls/rendering are removed; profile photos, cover photos and personal content remain. Legacy Swift profile views/editors also stop applying or modifying personal appearance. Existing encrypted appearance/background references survive unrelated edits, with no media deletion or reattachment. New profiles contain personal fields only.

The native appearance observer now observes color-scheme changes as well as theme changes so Clean's light/dark root background updates the shell. Exact-source iOS simulator and macOS CI are required before production. Chromium/WebKit exercise all 16 theme/scheme/viewport combinations and retired profile appearance. Physical-device visual checks and signed binary distribution remain follow-ups under #248/#49/#114.

Unified picker release verified: source `e9f9d36` passed exact-source full CI, iOS simulator/tests/launch and macOS build/contracts, followed by staging and production activation and all hosted palette checks. [Release evidence](evidence/unified-theme-picker-2026-11-30.md). Shared hosted UI is live; the updated bridge source is available but no new signed binary distribution or physical-device acceptance is claimed.

## Readiness issue evidence

December 5 audit: this release adds an explicit fixed-code allowlist to independent monitor observations, without changing web/API/iOS/macOS behavior, thresholds, authorization or response handling. Existing native capabilities remain implemented. Exact-source iOS and macOS automated release gates are required; physical-device/distribution follow-ups retain their existing status. Unknown issue text and protected snapshots are not retained.

The same operator-only audit includes binding an unconfirmed watcher to the confirmed outbox incident ID before dispatch; already started/uncertain turns are not relabeled. No native user behavior changes.

## Historical incident review collection — December 17

Operator-only audit: the Mac monitor now reads completed, acknowledged historical investigation turns independently of its current watcher. It never starts/resumes a turn, changes app/API behavior, or alters native privacy, logout or revocation. Shared iOS/macOS capabilities and physical-device/distribution follow-ups retain their existing status. Exact-source full CI, iOS simulator and macOS checks remain required before installing the forward monitor release.

## Monitor scheduling diagnostics — December 23

Operator-only audit: adds bounded numeric monotonic-duration, wall-clock-difference and event-loop timer-delay observations to the independent Mac probe. No web/API/iOS/macOS user behavior, transport timeout, retry, alert decision, privacy, logout or revocation change. The timer is request-local and cleared on success/failure. Existing shared native implementations and physical-device/distribution follow-ups retain their status. Exact-source full CI, iOS simulator and macOS gates remain required before installing this forward monitor release.

Monitor scheduling release verified: source `77a85d9` passed exact-source full CI, iOS simulator/tests/launch (attempt 2 after runner capacity failure), macOS, hosted readiness and nine production monitor journeys. [Release evidence](evidence/health-review-2026-12-23.md). This changes operator diagnostics only; signed native distribution and physical-device follow-ups are unchanged.

## Recovered incident notice coalescing — December 25

Operator-only audit: a completed review of an already recovered incident produces one notice stating recovery and remaining follow-up, instead of a redundant later recovery notice. Reviews of active incidents retain the subsequent recovery notice. Security escalation, raw failure/SLO history, fallback deadlines, web/API and shared iOS/macOS behavior are unchanged. Existing native implementation and physical-device/distribution follow-up status remain unchanged. Exact-source full, iOS simulator and macOS gates remain required before installing the monitor release.

Recovered-notice release verified: source `f7f76a0` passed exact-source full CI, iOS simulator/tests/launch, macOS, hosted readiness and ten production monitor journeys. [Release evidence](evidence/health-review-2026-12-25.md). Shared native implementation and physical-device/distribution follow-ups remain unchanged.

## Media card actions and square photo grids — December 28

The default iOS and macOS WKWebView shells share the photo/video card header overflow menu and square post photo-grid wrapper with the web UI (#257/#258). Existing owner, active-member and album-admin permissions, confirmation dialogs, reactions and comments are preserved. Menu dismissal and dialog focus restoration use the shared React implementation. No native bridge or new signed binary is needed. Exact-source native CI remains a release gate; physical-device visual acceptance is pending.

## Bounded post photo mosaics — December 28

The default iOS and macOS shells use the same adaptive multi-photo preview as web. Photo-only posts show at most five cropped preview tiles in a bounded mosaic; the existing viewer retains original dimensions, full captions and every photo in order. Keyboard activation, vertical touch scrolling, gallery access invalidation and focus restoration remain shared. Single-media and mixed-video posts retain their existing playable presentation. The media preview is capped, not text/comments. No bridge or signed binary change is required; exact-source native CI gates release, and physical-device visual acceptance remains pending under #260.

The shared full-photo viewer now scales originals up or down to the available viewport, anchors every image above a fixed two-line caption area aligned to the displayed image’s left and right edges, and expands long captions upward without moving the image or navigation. The caption disclosure resets between photos; Escape collapses it before closing the viewer. Chromium and WebKit regression coverage includes portrait, landscape and panoramic originals, small screens, viewport resizing, empty/short/long captions, keyboard navigation and focus restoration. Physical iOS/macOS visual acceptance remains pending.

### Vertical photo browsing and conversations — December 28

The shared web/iOS/macOS gallery opens multi-photo overflow as a full-post experience. At every screen width, the author/date, post text and post reactions/comments scroll away above the full-width original photos; portrait and landscape originals have the same width. Each photo has its own caption and discussion below it. Clicking an individual photo opens a separate fullscreen carousel with horizontal arrows, swiping and zoom. Overflow stays within the selected post. The browse nudge and secondary enlarge buttons are removed. Standalone-photo browsing retains cross-source pagination, retry and access invalidation.

Existing standalone/album photo conversations remain available. Migration 081 adds a separate media target to the existing encrypted interaction table for ordinary post attachments, without converting them to independently shared photos. Attachment writes use the source post's existing audience snapshot, enforce the media deadline and signed parent identity, and retain recipient filtering, blocks, retry tombstones, deletion journaling, export invalidation and cascade cleanup. Existing independently shared photo threads can have a different audience and are never merged or redistributed into the attachment thread.

Chromium/WebKit coverage verifies mobile stacking, portrait/landscape sizing, desktop arrows, scrolling post context, source isolation, pagination/retry, per-photo discussion placement, caption expansion, denied cache reuse and expiry. The full API suite covers independent and attachment conversations, isolation from parent/sibling discussions, encrypted readback, replacement/retry, owner deletion, export, blocks and cleanup. Shared WKWebView code supplies both native platforms; no bridge or signed binary change is needed. Exact-source native CI and physical-device acceptance remain pending; this is source availability, not a signed native release.

### Photo comment behavior parity — December 28

The shared web/iOS/macOS implementation gives both independent photos and post attachments nested replies, author edits with conflict detection, reactions on individual comments, the existing report disclosure dialog, and parent deletion that removes replies. The same comment bubbles, compact action controls, reaction picker/details and full-width composer are used throughout the photo surfaces. Post and photo discussions retain separate targets and existing audiences. Migration 082 preserves old signed comments as root comments, journals edited revisions for restore safety, invalidates stale exports, and retains deletion tombstones.

API tests cover both target types, cross-photo parent rejection, root/comment reaction isolation, signed edit validation, edit retries/conflicts, audience enforcement and cascade deletion. Browser checks at 320, 390 and 1200 pixels cover replies, edits, reporting, reactions, composer layout and failed-save retry. Shared WKWebView source supplies both native platforms; exact-source iOS/macOS CI and physical-device acceptance are still pending, with no production deployment claimed (#260).

The post and photo composers now share `CommentInput`: the mention hint appears only in the empty placeholder, and the submit button sits inside the input boundary. Text and comment actions share one border. Opening a desktop discussion extends the vertically scrollable photo panel below a fixed-size image instead of allocating space away from the image. Chromium/WebKit regression verifies that opening the discussion preserves image dimensions and horizontal navigation.

Photo overflow uses full-width vertical stacking at every screen width. The earlier width-dependent carousel switch is removed. Individual photo clicks open the fullscreen carousel; clicking a photo within the full post opens it over the mounted post, preserving scroll position and comment drafts. The same aligned two-line captions, subtle inline ...more expansion, zoom, keyboard navigation and swipe handling remain in the fullscreen viewer. Chromium/WebKit coverage includes both entry paths, nested close behavior, resizing and access invalidation.

## Responsive bottom navigation — December 28

The shared web/PWA and default persistent iOS/macOS WKWebView shell now use Feed, Share, My wall and More when the responsive layout displays bottom navigation. More exposes Albums, Connections, Groups, Notifications and Settings. Wide layouts retain the existing sidebar and ordering. Routing, save guards, suspended-member restrictions and Feed unread badges remain intact. No native bridge or binary change is required for the hosted shell; the alternate SwiftUI interface retains its platform-specific navigation with all destinations accessible.

Local responsive browser checks verified the four destinations at 390px, access to Albums through More, active More indication, My wall navigation, and the unchanged eight-link desktop sidebar at 1280px. Exact-source iOS simulator and macOS checks remain required before production. Physical-device and distribution acceptance remain pending under #49/#114; local browser checks do not constitute device verification.

## required-new-account-2fa

Issue [#264](https://github.com/porchday/porchday/issues/264). New accounts receive a server-enforced enrollment gate before member APIs or the encrypted vault become available. Shared SwiftUI RootView/AppModel route MFA_SETUP_REQUIRED to AccountSecurityView on iOS and macOS, including session restoration. The setup screen provides local QR/manual setup, backup codes with acknowledgment and authenticator verification; required accounts have no disable action. Existing accounts retain optional MFA. Password resets do not remove the server policy. Sign-in 2FA does not replace encryption recovery.

Validation: native bootstrap regression added for setup routing, absence of a member/vault unlock, and subsequent unauthorized-session handling. Local full native build/tests could not run because this Mac has only Command Line Tools, not Xcode. Exact-source native CI and hosted/physical-device checks remain pending; no production release is authorized by this note.

## Password-backed signup candidate — December 29

The local web/API candidate for #264/#228 changes credential derivation, adds verified sign-in passkeys, and backs up initial encryption keys with the password. Recovery-note saving is optional. Existing password protocols and encryption-recovery methods remain supported by the server.

The released iOS/macOS WKWebView shells use the same hosted signup, WebAuthn, password-capsule and recovery UI. Their existing associated-domain entitlements cover the production relying party. The alternate SwiftUI client now implements the same client credential derivation, platform passkey enrollment/assertion, fresh-login authenticator handoff, automatic key setup/unlock, optional recovery-secret saving, atomic password changes and old-password/recovery-secret rewrap after reset. It keeps old recovery-secret backups and legacy login credentials readable.

The native PBKDF2/AES-GCM implementation was compiled with the local macOS SDK and cross-checked in both directions against the web protocol. PasswordAccessTests pins a synthetic web fixture and verifies member binding, wrong-password rejection and password rewrap. Exact-source iOS/macOS application CI is still required; no new production deployment or signed distribution is represented here. The owner reported successful mobile-browser passkey enrollment on December 29; installed-app passkey acceptance remains a separate follow-up.

## Shared photo and video viewer — December 30

The production iOS and macOS apps both launch WebShellRoot and use the hosted shared media components. This release gives videos and photos the same fullscreen shell, close/focus restoration, previous/next controls, keyboard navigation and swipe handling. Mixed posts retain every attachment in order, including video, in both the vertical post viewer and fullscreen carousel. Native video controls retain seeking; photo zoom/pan stays separate from slide navigation. Feed videos use full-width bounded previews, centered square play controls, captions above the media and the authorized audience label. Photo-only mosaic geometry is unchanged.

Local Chromium/WebKit checks cover encrypted playback, mixed-media order, close/focus, mobile fit and control-strip exclusion. Chromium touch events and WebKit pointer drags were checked; physical iOS touch and installed-app playback remain follow-up verification under #181/#49/#114. The hosted WKWebView implementation needs no bridge or signed-binary change. Exact-source iOS simulator and macOS build/test CI is required before production activation; this audit does not claim those pending checks passed.

## Compact lightbox controls — December 30

The shared web/iOS/macOS viewer hides overlaid arrows at widths up to 640px or landscape heights up to 480px, reveals them on hover for fine pointers, and preserves keyboard-focus visibility. Touch swipe navigation stays available. A forward swipe beyond the confirmed last item closes the fullscreen viewer; pagination errors remain visible instead of dismissing it. The close button retains a subtle focus outline without the global double ring. Shared WKWebView behavior requires no bridge change. Browser regression covers compact input modes and end-of-gallery dismissal; physical-device acceptance remains pending under #181/#49/#114.


## Landscape lightbox fit — December 30

The shared web/iOS/macOS viewer uses the full short-landscape viewport for uncropped media. Toolbar and captions overlay instead of reserving 128px of vertical space; empty captions reserve no space. Video captions sit above the native control strip. The same mounted image refits on portrait/landscape rotation, and mouse navigation reveals only over media or navigation controls. Local Chromium/WebKit regression checks include iPhone 16 dimensions and reduced Safari viewport height. WebShellRoot shares this implementation without a bridge change. Exact-source native CI is required before deployment; physical iPhone confirmation remains pending in #181.

## Safari visible viewport and viewer scroll lock — December 30

The shared web/iOS/macOS shell tracks visual viewport resize and scroll events for the mobile dock and both fullscreen media viewers. The viewer uses a shared, reference-counted fixed-body scroll lock so nested galleries preserve the original feed position and restore it only when the last viewer closes. This addresses the reported iPhone 16 Safari dock drifting and incomplete lightbox coverage. Chromium/WebKit tests model visible viewport changes independently of layout size and verify nested dismissal and scroll restoration; actual-app playback/navigation checks pass. The device-specific report is not reproduced on physical hardware here, so iPhone Safari acceptance remains pending in #177/#181. Both native WebShellRoot implementations share the change; no bridge or native binary change is required. Exact-source native CI gates production.

## Lightbox zoom area — December 30

The shared photo viewer expands its clipping and gesture area to the available lightbox content area while zoomed, preserving the fitted image size as the zoom baseline. Panning is bounded by the enlarged image relative to that viewing area and reclamped on zoom/rotation. Reset restores the fitted photo and zero pan. Chromium/WebKit coverage verifies pixels outside the original fitted rectangle remain visible and controls/rotation remain usable. Web and both native WebShellRoot clients share the component; no native bridge change is required. Fullscreen toolbar/captions now overlay at all sizes. Video uses the same zoom/pan gestures and toolbar; zoomed playback keeps play/pause, seek and mute controls in screen space and restores native controls at reset. Chromium/WebKit checks cover gesture dispatch, playback, seek, mute, rotation and reset; actual-app encrypted video playback was verified locally. Arrow keys page at any zoom level while native video/input keys retain their own behavior. Horizontal trackpad wheel bursts page once at fitted zoom and pan while zoomed; pinch-style Ctrl-wheel zoom remains available. Shared Chromium/WebKit coverage includes gesture momentum across photo/video remounts. PRs #275/#276 are merged and deployed after exact-source web/iOS/macOS CI for `20773f6f1cecdcbb15094fef6a42aa8fc0d5a91a` passed. iOS/macOS attempt 3 succeeded after two runner-allocation failures; staging and production browser/session checks passed. [Release evidence](evidence/lightbox-zoom-release-2026-12-30.md) distinguishes local interaction coverage from hosted checks. Physical-device and hardware-trackpad acceptance remain pending in #181. No native binary was distributed.

## Safari overscroll positioning — December 30

The shared viewport tracker clamps transient offsets to the layout viewport bounds before positioning the mobile dock and fullscreen viewers. This prevents elastic overscroll from moving fixed surfaces inward while preserving legitimate keyboard and pinch offsets. The same tracker is used by web and both native WebShellRoot clients; no platform bridge or binary change is required. Chromium/WebKit regression tests model negative and excessive positive offsets, keyboard/chrome resizing and nested viewer scroll restoration. Real iPhone Safari rubber-banding remains an owner/device check in #177; automated offset simulation is not physical-device acceptance. Exact-source iOS simulator/macOS CI passed for `20773f6f1cecdcbb15094fef6a42aa8fc0d5a91a`, and the shared UI is deployed to staging and production. [Release evidence](evidence/lightbox-zoom-release-2026-12-30.md) records successful checks and retained failure history. This does not claim signed native distribution.

## Browser-owned mobile dock — December 30

The owner reports continuing iPhone Safari pull-to-refresh bounce after the previous offset clamp. This candidate removes the mobile dock's visual-viewport bottom/width overrides and the app-wide tracker subscription. The browser now owns fixed-bottom positioning during scrolling and toolbar animation; open photo/video viewers retain their own reference-counted viewport tracking and scroll lock. Native pull-to-refresh and document scrolling are not disabled. With the software keyboard open, the dock follows the browser's fixed-position behavior rather than being explicitly lifted above the keyboard.

The shared iOS/macOS WebShellRoot uses the same CSS and components; no bridge or binary change is required. The alternative native navigation is unchanged. Two changing-height regressions failed before the fix; 37 Chromium/WebKit layout/gallery/viewport tests and web typecheck pass after. Tests compare dock geometry to a native fixed-bottom reference, cover scrolling and rotation, and retain modal resizing and nested scroll restoration. They do not emulate iOS compositor physics. Exact-source iOS simulator and macOS CI passed for `48508c4f411fd9ce54c1765bc2c26c7cf7269d42`; PR #277 is merged and the shared UI is deployed to staging and production. [Release evidence](evidence/safari-native-dock-release-2026-12-30.md) records hosted browser acceptance and 23/32 candidate continuity samples with zero failures. Physical iPhone pull-to-refresh, toolbar expansion/collapse, keyboard open/close and orientation acceptance remain #177. No native binary was distributed.

## Unlock routing and account help — December 30

Local shared-web candidate distinguishes a failed backup lookup from confirmed recovery-only access. The existing short-lived, member-bound login handoff remains available for a retry. Password and recovery inputs are separate; password-backed accounts default to password unlock, with recovery available only after choosing it. Account safety/deletion routes remain reachable under Account help, with Sign out visible. WebShellRoot iOS/macOS clients share this behavior; no bridge/protocol/schema change is made. Alternate SwiftUI recovery behavior is unchanged and requires review before release. Chromium/WebKit checks cover failed/malformed reads, retry with automatic unlock, manual password fallback and legacy encrypted history. Native CI and owner local acceptance remain pending; not deployed.

Local unlock routing validation (December 30): backup-read failures and malformed responses render Retry; `RECENT_AUTH_REQUIRED` renders Sign in again with Sign out. Chromium and WebKit regression tests cover all three states, password fallback, automatic unlock and legacy history. Actual-app Chromium repeated sign-out/password+2FA sign-in and encrypted-post restore passed. Full-app WebKit sign-out timed out and remains unverified; this is not native/Safari device acceptance. No deployment authorized for this preview.

December 30 local refinement: expired backup authorization now uses the existing confirm-password endpoint inline, including required authenticator confirmation. The password remains in component memory and is cleared after success; successful confirmation resumes backup lookup and decryption without replacing the session. Chromium/WebKit regressions cover invalid passwords, required/invalid TOTP, and successful encrypted-history unlock without sign-out. Shared WKWebView receives this web change; native release checks and owner local acceptance are still pending. No deployment.

Local sign-in copy/styling refinement: the shared web/WKWebView re-confirmation screen uses “Sign in again”, “Enter your password to continue”, and “Sign in”, with the existing PublicHeader and login form/feedback styles. Authentication and recovery behavior are unchanged. Owner preview remains required before deployment.

Local account-help refinement (December 30): shared web/WKWebView auth footers link to /account-help, outside the vault gate. Signed-out users see sign-in/support links; signed-in users also retain existing guarded deletion controls. Account switching and joining from the locked footer run signOutSafely before navigation. Chromium/WebKit help visibility and unlock regressions pass. Native release validation and owner local acceptance remain pending; no deployment.

December 30 local validation follow-up supersedes the earlier WebKit sign-out timeout: revision c7e9ec7 avoids ungranted browser push lookup and bounds granted lookup to 1.5 seconds before continuing server sign-out. Native-shell cleanup remains unchanged. Real local Chromium/WebKit aged-session inline password+2FA unlock, account switching and post-sign-out login pass; session identity/expiry are preserved during inline confirmation and saved device keys are cleared on logout. Direct /account-help now bootstraps the existing session. See docs/evidence/local-signin-validation-2026-12-30.md. Physical Safari and native release CI are not claimed; this remains local-only.


December 30 inline sign-in release: PR #278/source `7b27c0359a7dbb1b8c013d745c940547c4b434ff` passed exact-source iOS simulator and macOS build/tests and the maintained production native-parity gate. Production WebShellRoot uses the shared inline sign-in/account-help UI; the alternate PreviousNativeApp requires DEBUG plus the legacy testing flag. No API/schema/bridge change or native binary distribution occurred. The web release is deployed after staging and production acceptance; earlier local-only notes are historical. Physical Safari and installed-native acceptance remain pending. See [release evidence](evidence/inline-signin-release-2026-12-30.md).

## Single-media proportions — December 31, 2026

Single photo and video feed previews preserve source portrait/landscape aspect ratios without a square minimum or viewport-height crop. Multi-item mosaic geometry and full-screen gallery behavior are unchanged. Production iOS and macOS WebShellRoot clients use these same web components; no native bridge, API, schema or encryption changes are required. Exact-source iOS simulator and macOS build/tests remain release gates. Physical-device checks are not claimed.
