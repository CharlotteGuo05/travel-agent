# Preview readiness

PR #19 prepares the UI for review. Deployment belongs to #20 after the owner approves and merges #17–19. Keep AI Assistant out of this release.

## Before building the preview

- [ ] Record the release commit, previous working deployment and database snapshot. Use an isolated preview database and fictional accounts only.
- [ ] Apply all migrations in order. Check the last three entries against the database migration history. This UI change adds no migration.
  - `20261222000100_wishlist.sql`
  - `20261223000100_flexible_timeline.sql`
  - `20261223000200_hotel_rest.sql`
- [ ] Set server-only `DATABASE_URL`, exact HTTPS `APP_ORIGIN` and stable, environment-specific `USER_ID_KEY` (64 hex digits). Never copy local keys or enable test sign-in scripts on the host.
- [ ] Before building, configure `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` restricted to the preview origin and required browser APIs, plus `NEXT_PUBLIC_GOOGLE_MAP_ID`. Check server API restrictions, enabled services and quotas for `GOOGLE_PLACES_API_KEY`, `GOOGLE_ROUTES_API_KEY`, `GOOGLE_WEATHER_API_KEY` and optional `AERODATABOX_RAPIDAPI_KEY`. See the [integration notes](../README.md).
- [ ] Use Node 24 and npm ci. On an isolated local database run npm run check, then TEST_AUTH=1 npm run test:e2e. Never point these tests at hosted data.

## Local review record

48 unit tests and 30 browser cases passed against the production build with a local PostgreSQL database. The browser projects use Chromium desktop and Pixel 7 emulation. The same fictional Chicago trip exercises 320, 375, 430, 1024 and 1440 CSS pixels. The screenshots show the no-cover and missing-location states. To regenerate, set PR19_SCREENSHOTS=1 for the browser run and inspect /tmp/p19-*.png.

[375](ui/preview-375.webp) · [430](ui/preview-430.webp) · [Wishlist](ui/preview-sheet.webp) · [1024](ui/preview-1024.webp) · [1440](ui/preview-1440.webp)

## Hosted smoke test for #20

Repeat on desktop and a physical phone with the same test trip. Record the URL, commit, device, outcome and any blocking issue before sharing.

- [ ] Sign in, open the trip, check light, dark and empty covers, switch days and verify the selected date survives reload. Check keyboard focus, sheet swipe, safe areas, map collapse and comment dismissal.
- [ ] Add an untimed Wishlist item, move it to the day and back, reload and check ordering and booking state. Add hotel rest at an existing hotel. Check fixed times, unknown durations, route choices and save failures.
- [ ] Verify map pins and fit with real credentials. Block provider access and confirm the itinerary stays usable. Restore access and retry. Check the browser console for duplicate Maps registration.
- [ ] Invite an editor and a viewer. Verify comments, editing restrictions, revocation and private booking visibility. Upload and download a fictional multi-chunk attachment within host limits.
- [ ] Hold release for data loss, unauthorized access, broken sign-in or a blocked planning workflow. Live provider responses, hosting limits and physical Safari remain unverified locally.

## Rollback

Stop sharing the preview, pause writes if data integrity is uncertain and restore the recorded working deployment with its matching environment. For a UI-only rollback keep the #18 schema and the same encryption key. Verify sign-in, saved tracks and attachment access. If a migration failed, preserve the failed database and reconcile new writes before restoring the snapshot to an isolated database. Validate it before switching connections.
