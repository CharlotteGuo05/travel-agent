# Preview readiness

PRs #17–19 are merged. PR #20 deploys the [feat/preview branch](https://travel-agent-git-feat-preview-charlotteguo05.vercel.app/trips) for installation testing. Use this stable HTTPS address for bookmarks, installation, sign-in and invitations. Per-commit URLs may reject writes. Production rollout and AI Assistant remain separate.

## Environment isolation

In Vercel, scope these variables to Preview and the reviewed branch. Never put preview secrets in a public PR or reuse production credentials. Remove inherited production secrets from the Preview scope in the dashboard after reviewing other deployments. Separate variable names isolate application reads but cannot prevent build scripts from accessing inherited values.

| Preview setting                                                   | Purpose                                                                                                              |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `PREVIEW_DATABASE_URL`                                            | TLS connection to a separate, migrated PostgreSQL database. Verify project identity independently of the URL string. |
| `PREVIEW_USER_ID_KEY`                                             | Stable 32 random bytes as 64 hex digits, generated in a secret manager.                                              |
| `PREVIEW_APP_ORIGIN`                                              | Optional exact HTTPS origin without a trailing slash. Defaults to the system-provided VERCEL_BRANCH_URL with HTTPS.  |
| `PREVIEW_MAPS_BROWSER_KEY`, `PREVIEW_MAP_ID`                      | Public Maps browser settings. Restrict the key to the branch origin and Maps JavaScript and Places APIs.             |
| `PREVIEW_GOOGLE_PLACES_API_KEY`                                   | Server places lookup.                                                                                                |
| `PREVIEW_GOOGLE_ROUTES_API_KEY`, `PREVIEW_GOOGLE_WEATHER_API_KEY` | Server routes and weather. Omitted keys use the preview Places key if authorized.                                    |
| `PREVIEW_AERODATABOX_RAPIDAPI_KEY`                                | Flight schedule import.                                                                                              |

Enable Vercel system variables, verify VERCEL_ENV is preview and redeploy after configuration changes. Confirm service quotas and billing alerts in each provider console. Do not use local database setup scripts against a hosted instance. Missing preview settings leave guest screens available while authenticated features remain unavailable.

## Install and launch

Open Me → Help → Add to Home Screen. On iPhone, use Safari Share and enable Open as Web App if offered. On Android, use the install button when available or Chrome's menu. Verify a fresh standalone launch opens /trips, sign in with an existing test UserID, create a trip, quit and reopen. Sign out, go back and verify that private content stays inaccessible. Repeat after revoking membership. Confirm a failed edit remains unsaved during connection loss and retry it after reconnecting. Refresh after the next deployment without reinstalling. No service worker caches private responses.

[Mobile installation help](ui/install-mobile.webp) · [Desktop](ui/install-desktop.webp)

## Before building the preview

- [ ] Record the release commit, previous working deployment and database snapshot. Use an isolated preview database and fictional accounts only.
- [ ] Apply all migrations in order. Check the last three entries against the database migration history. This UI change adds no migration.
  - `20261222000100_wishlist.sql`
  - `20261223000100_flexible_timeline.sql`
  - `20261223000200_hotel_rest.sql`
- [ ] Verify separate Preview settings above and the provider restrictions. See the [integration notes](../README.md) for local configuration.
- [ ] Use Node 24 and npm ci. On an isolated local database run npm run check, then TEST_AUTH=1 npm run test:e2e. Never point these tests at hosted data.

## Local review record

51 unit tests and 36 browser cases passed against the production build with a local PostgreSQL database. The browser projects use Chromium desktop and Pixel 7 emulation. The same fictional Chicago trip exercises 320, 375, 430, 1024 and 1440 CSS pixels. The screenshots show the no-cover and missing-location states. To regenerate, set PR19_SCREENSHOTS=1 for the browser run and inspect /tmp/p19-*.png.

[375](ui/preview-375.webp) · [430](ui/preview-430.webp) · [Wishlist](ui/preview-sheet.webp) · [1024](ui/preview-1024.webp) · [1440](ui/preview-1440.webp)

## Hosted smoke test for #20

Repeat on desktop and a physical phone with the same test trip. Record the URL, commit, device, outcome and any blocking issue before sharing.

- [ ] Sign in, open the trip, check light, dark and empty covers, switch days and verify the selected date survives reload. Check keyboard focus, sheet swipe, safe areas, map collapse and comment dismissal.
- [ ] Add an untimed Wishlist item, move it to the day and back, reload and check ordering and booking state. Add hotel rest at an existing hotel. Check fixed times, unknown durations, route choices and save failures.
- [ ] Verify map pins and fit with real credentials. Block provider access and confirm the itinerary stays usable. Restore access and retry. Check the browser console for duplicate Maps registration.
- [ ] Invite an editor and a viewer. Verify comments, editing restrictions, revocation and private booking visibility. Upload and download a fictional multi-chunk attachment within host limits.
- [ ] Hold release for data loss, unauthorized access, broken sign-in or a blocked planning workflow. Live provider responses, hosting limits and physical Safari remain unverified locally.

## Rollback

Stop sharing the preview, pause writes if data integrity is uncertain and restore the recorded working deployment with its matching environment. Keep the #18 schema and stable preview encryption key. Before rolling back to code predating #20, ensure the legacy names point exclusively to preview resources or disable preview access. Verify sign-in, saved tracks and attachment access. If a migration failed, preserve the failed database and reconcile new writes before restoring the snapshot to an isolated database. Validate it before switching connections.
