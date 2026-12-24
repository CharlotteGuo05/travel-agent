# Mobile web release

[Production](https://travel-agent-virid-theta.vercel.app/trips) · [Release candidate](https://github.com/CharlotteGuo05/travel-agent/tree/chore/mvp-release) · [Device checks](mobile-qa.md)

## What is live

The last verified main commit is `a764271` ([Vercel deployment](https://vercel.com/charlotteguo05/travel-agent/DNzhDzp3Um8c3LrXRAfYSU57y3fi)). Keep this deployment as the rollback target until the next version passes checks. The merged #22 ended at 07b3b97. This release includes its two later fixes for trip detail recovery and migration checks. No new production migration is needed. The Wishlist, flexible timeline and hotel rest changes are already present.

## Evidence before release

- Production served /trips, /me, the manifest and all four PNGs. The three anonymous API probes returned 401 with no-store. Repeat with `npm run release:smoke`. This command makes ten unauthenticated GET requests and never follows redirects.
- Supabase reported healthy. The production schema passed the read-only contract in `supabase/release-check.sql`. This checks actual objects because historical changes were applied outside the migration ledger.
- The local PostgreSQL 17 rehearsal loaded old fixtures, applied remaining migrations, streamed a custom-format dump into a fresh database, then verified the original itinerary, memberships, privileges and schema. A simulated missing hotel_rest column correctly blocked release.
- Local browser tests cover invitation redemption, directions links, attachment sharing and revocation. WebKit and Chromium phone profiles are simulations.

## Before approving main

- [ ] Confirm an accessible hosted backup and its timestamp, retention and recovery target. Confirm the matching encryption key is recoverable in the secret manager. Do not paste keys or database URLs into release notes.
- [ ] Confirm Vercel system variables are enabled. The repository sets the build command to npm run build. Production validates HTTPS APP_ORIGIN, the encryption key format and a read-only database connection. Confirm APP_ORIGIN exactly matches the intended public origin and that production secrets are excluded from Preview scope.
- [ ] Check browser key website and API restrictions, server key service restrictions, Routes and Weather access, Google Cloud quotas and billing alerts, and AeroDataBox usage notifications. Presence checks alone cannot establish these.
- [ ] Record physical device results from the mobile checklist. With two dedicated test accounts on the production domain, create a fictional trip, redeem an invite, open Directions and check a synthetic shared ticket. Revoke membership and verify the old ticket URL fails. Never use a personal itinerary or real ticket.

## Deploy and recover

1. After owner approval, merge into main. Verify the Vercel build log contains the database release check success message. Record the exact merge SHA and deployment URL. Keep the previous deployment available.
2. Run npm run release:smoke against the production alias. Repeat sign-in, trip detail, invite, directions, ticket and installed-app checks. Record the build, device, outcome and any blockers before announcing availability.
3. For an authorization regression, lost edits, broken sign-in or inaccessible trips, stop rollout. If the build failed, leave the previous deployment serving traffic. If already promoted, use Vercel Rollback to the verified deployment above, then repeat the smoke tests and authenticated checks.
4. Keep the current compatible schema and stable key for an application rollback. For suspected data corruption, pause writes, preserve the affected database, restore a backup into a separate project, reconcile later writes and verify access and attachment decryption before any approved cutover. A live rollback was not performed during preparation.
