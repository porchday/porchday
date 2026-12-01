# Seasonal themes and winter icon — November 30, 2026

Christmas, Hanukkah and Winter backgrounds/profile colors are live on Porchday. The final icon has cream corn on slate blue, with dense, evenly scattered snowflakes in two sizes (the smaller is 80% of the larger). Artwork is bundled locally.

## Sources and deployment

- Theme-only source: `8453bb6345748e048fcd6e4dcc8140b11c82b32e`, deployed first at the owner’s request.
- Final icon/application source: `06e64a42e355f39188631162c3f95f168db23dba`.
- Merged to main in [PR #249](https://github.com/porchday/porchday/pull/249), merge `e61b4985838257b442b876fc335c11559851c831`.
- Staging frontend: `8f1b481b-189a-498e-a98f-861a7159767b`.
- Production frontend: `d7800bf6-47b4-46f7-9e58-1b8e440c3cdb`, accepted December 1 at 00:07 UTC (November 30 Pacific).
- API versions, schema, authentication behavior and live operational settings were preserved.

## Validation

Local web build/typecheck and 44 focused appearance, icon and upload-recovery tests passed. Exact-source push CI passed: [web](https://github.com/porchday/porchday/actions/runs/46538802081), [secret scan](https://github.com/porchday/porchday/actions/runs/46538802079), [iOS simulator](https://github.com/porchday/porchday/actions/runs/46538802071), [macOS](https://github.com/porchday/porchday/actions/runs/46538802321), and browser CI.

The maintained activation controller verified provider inventory, retained assets and rollback compatibility, authenticated readiness/profile/feed/revocation/logout journeys, and existing-tab/fresh-tab browser rendering. The final staging activation had 17 continuity samples and production had 15, with no failed samples. Owned test sessions were revoked and all fixture rows removed. Hosted desktop/mobile theme selection and reload persistence passed at 1280px and 390px, with no horizontal overflow or page errors. Versioned PWA icons and SVG/apple-touch aliases matched the candidate bytes exactly. Domain routing and PWA identity checks passed.

## Release recovery and remaining verification

An initial inactive-upload HTTP 500 was reconciled only after a matching failed provider audit event, stopped uploader, complete version absence, and unchanged inventory were verified. Commit `59717bc` adds tested rejection/archiving for this case without allowing original-operation replay.

The first icon staging activation encountered mixed baseline/candidate asset hashes during propagation and exhausted the verification deadline. Its original browser observation could not be recovered. The candidate was rejected through the browser gate and the same operation reconciled to a verified rollback. A fresh operation passed all required checks. The timing investigation remains tracked in [#3](https://github.com/porchday/porchday/issues/3).

Shared iOS/macOS web behavior and native icon source assets are implemented and automated checks passed. Physical-device visual acceptance remains pending under [#248](https://github.com/porchday/porchday/issues/248); installed native app icons require signed binary distribution, tracked separately under [#49](https://github.com/porchday/porchday/issues/49) and [#114](https://github.com/porchday/porchday/issues/114).

Historical intermittent storage/network failures remain under investigation in [#55](https://github.com/porchday/porchday/issues/55). The November 30 fast denial-publication failure matched the previously tested failure class; this frontend release does not claim to resolve its provider cause. Raw traces, audit receipts and session evidence remain private.
