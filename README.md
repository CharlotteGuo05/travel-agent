# Travel Agent

A mobile-first web app for planning trips with friends. Create a Trip, choose a cover and browse your upcoming and past Trips. Sign in through Me with a real local account.

[Preview configuration, installation and rollback](docs/preview-readiness.md)

Use **Me → Help → Add to Home Screen** to install Travel Agent. The app opens at /trips and requires an internet connection. Regenerate the app icons with `node scripts/app-icons.mjs`. Vercel Preview uses separate settings documented above. Local development and production use the names below.

[Mobile QA and device sign-off](docs/mobile-qa.md)

[Production release and recovery](docs/production-release.md)

## Run locally

Use Node.js 24 and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Edit `src/app/page.tsx` to try hot reload.

## Test UserID sign-in locally

With Docker Desktop running, stop the dev server and run these commands after installing dependencies.

```sh
npm run db:up
npm run dev
```

Open [localhost:3000](http://localhost:3000) and choose **Me → Create UserID**. Save the private credential in a password manager. Sign in with it in a separate browser profile. Restart the first browser, then sign out there. The second profile stays signed in. There is no email recovery. Never share a UserID or include it in a screenshot.

- The first run generates a private, gitignored `.env.local`, starts PostgreSQL 17 on loopback port 54329 and applies pending migrations. Keep this file with your local database. Existing custom configurations are never overwritten. Local Docker uses the development database owner. Never reuse that connection in production.
- `npm run db:stop` stops the container. The named volume and accounts persist. Rerun `npm run db:up` to resume. Only run this helper against your own local Docker daemon.
- Local sign-in expects exactly `http://localhost:3000`. A different port requires changing APP_ORIGIN and restarting Next.js. Plain HTTP over a LAN is unsupported.
- For a hosted deployment configure a trusted server-side DATABASE_URL, the exact HTTPS APP_ORIGIN and a persistent USER_ID_KEY (32 random bytes encoded as 64 hex digits). Never expose these through NEXT_PUBLIC variables. Use a separate key and database per environment. Apply all migrations in order before starting the app.
- The independent session cookie lasts 30 days, renewed on use. The session table stores a digest. Private UserIDs are encrypted for owner retrieval. Rate limits use shared PostgreSQL counters (10 creations and 20 login attempts per minute per source). Outside Vercel, clients share the local bucket.

## Verify a change

```sh
npm run check
npx playwright install chromium webkit
npm run test:e2e
```

The check runs Prettier, ESLint, strict TypeScript with generated Next.js types, Vitest and a production build. Run it again after changing source files. Playwright starts that build on port 3100 and checks desktop Chromium, Pixel 7 emulation and, with MOBILE_QA=1, selected iPhone 15 WebKit scenarios. On Linux, use `npx playwright install --with-deps chromium webkit` if browser libraries are missing.

After `npm run db:up`, run `TEST_AUTH=1 npm run test:e2e` to include sign-in tests. They create test accounts. Use a local development database only.

Use `npm run format` to apply formatting, `npm test` for unit tests, and `npm run start` to serve an existing production build. CI runs the full sequence for pull requests to main and pushes to main.

## Contributing

See [AGENTS.md](AGENTS.md) for terminology, branch conventions and review expectations.

## Database checks

With Docker running, use `bash supabase/tests/run.sh` from the repository root. The script starts an isolated PostgreSQL 17 container, creates stand-ins for Supabase roles, applies migrations in filename order, loads fictional fixtures, runs SQL assertions and removes the container. No Supabase account or environment variables are needed.

See [database notes](supabase/README.md) for access rules, migration boundaries and expected write behavior.

## Me

Go to [Me](http://localhost:3000/me) to edit your display name and choose initials, a travel icon or a single emoji. Changes follow your account across devices. Only the active session can update its own profile. Display names are visible to companions, so keep credentials out of them.

The server stores the icon identifier or Unicode emoji in the existing avatar_path field. No new migration is needed. My Trips shows owned Trips and explicit memberships separately.

## Trip List

Run `npm run db:up` after pulling changes to apply the cover, destination, draft and comment migrations to an existing local database. No new keys are needed. Visit [Trips](http://localhost:3000/trips), choose **New Trip**, and search worldwide by city on the Trip Detail Page. Click the title, dates or cover to edit inline. Changes save automatically from the first edit, even before choosing a city. Click more for another stop. Type one emoji or letter on the cover or double-click for a photo. Both dates default to today on your device. Choose a match using the region shown. Country, coordinates and local time zone are filled automatically.

- Add, remove or reorder destinations. The first stop controls countdowns, date selection and filters. Each stop stores its GeoNames ID, coordinates, country, region and selected time zone. Existing single-city Trips keep their original details.
- The city directory comes from [GeoNames cities1000](https://download.geonames.org/export/dump/) via cities-1000-structured 1.0.1, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app filters, ranks and reformats the bundled snapshot on the server. Some small places and recent changes may be absent. No external API key is needed.

- Covers accept one emoji or a JPEG, PNG or WebP under 4 MB. The server strips metadata and stores a scaled WebP (up to 800 px and 512 KiB) in PostgreSQL. Only owners and members may fetch it. No original upload is retained.
- Day counts and filter boundaries use the destination calendar. A one-month filter from January 31 ends on the last day of February. Active Trips always remain visible. Past Trips appear under All trips.
- Creating a Trip opens its first day. Opening a saved Trip selects today, or the closest day in the Trip. Owners and Editors can edit cities, dates and cover in place. Only owners can delete a Trip. Members can leave.

## Trip Detail Page

Click a day to update the selected date in the URL. Reload or copy the member link to open that day. Invalid dates fall back to the closest Trip day to today at the first destination. The header autosaves in place. Date edits must include both dates of every Trip Track.

Open Comments beside the itinerary on desktop or in a bottom sheet on mobile. Members can comment and reply. Authors, editors and owners can toggle the status pill between Unresolved and Resolved. Authors and the Trip owner can delete comments and individual replies immediately. Deleting a thread also removes its replies. No Trip Track changes are involved.

The gallery reads ordinary photos from existing Trip Track attachments, sorted by itinerary order. An attachment with only_me visibility is available only to its uploader while they still have access to the Trip. The server checks membership again for each image. Cover uploads continue to use the local database without extra configuration.

For private Supabase Storage photos, set SUPABASE_URL (HTTPS project origin), SUPABASE_SERVICE_ROLE_KEY and TRIP_PHOTO_BUCKET on the server only. Store bucket-relative paths in object_path. Do not expose the service key to the browser. New photos use the encrypted booking store and do not require a Storage bucket. The gallery accepts JPEG, PNG and WebP up to 10 MB and 25 MP.

## Wishlist

Apply the wishlist migration before deploying. Existing Trip Tracks stay on the itinerary. Use **Add to Wishlist** above the map in the right half of the desktop layout or expand Wishlist above the mobile navigation. Save a name without a date, even for a hotel or flight. Wishlist skips the booking status question. New ideas default to Pending. Manage status in the itinerary. Groups appear in Flight, Hotel, Restaurant, Activity order, newest first. Choose an optional duration at the final step or tap the selected pill again to clear it. Saved ideas do not extend Trip dates or create map stops.

## Trip Track editor

Open a saved Trip and choose a day. Owners and editors can use **Add to Itinerary** above the day pills. Start with a name and date for an untimed activity. Flights require both local times and time zones. Hotels require a later check-out date. Use the card’s ellipsis to edit or delete the plan. Deleting a Trip Track does not cancel a reservation.

The editor retains input on failure. A repeated creation request uses the same ID. A stale edit shows the latest version and preserves your draft. The itinerary options are Flight, Hotel, Restaurant and Activity. Booked offers private details immediately after scheduling. Pending can add these from Review. The Track menu opens the saved link and attachment.

### Booking files and Gmail

Run `npm run db:up` to apply migrations through `20261216000100_booking_files.sql` before starting the app. Keep USER_ID_KEY stable. Existing single-file bookings remain private. The encrypted per-user booking holds up to 50 files (100 MB combined per traveler per Trip Track), confirmation number, HTTPS booking link and personal Gmail message link. New files upload in 2 MB chunks on save. PostgreSQL stores encrypted chunks separately and streams downloads after checking membership and visibility. Unfinished uploads expire after 24 hours and are cleaned up on subsequent uploads. Legacy inline files remain readable. Verify streaming and response sizes on the deployment host. Deleting the Track cascades to bookings and gallery handles.

From Booking details, attach PDFs or images. Label images as Ticket, QR code or Photo. Only explicitly labeled photos appear in the gallery. Only me is the default. Select Only me or Trip members side by side. The blue pill shows the active choice for each item. Anyone with a downloaded copy can keep it. Removing membership blocks new requests. Attachments here are uploaded separately, never read from Gmail.

Open a message in Gmail on the web, copy the full mail.google.com URL and paste it in Gmail link. Open Gmail uses a standard HTTPS link with no referrer. The OS may open an associated app or the web page. Sign in with the correct Google account there. The app does not request Gmail OAuth, verify mailbox ownership or sync email. Only the Travel Agent account that saved the link receives it. Other members see a notice and explicitly shared items. Preview responses are private and uncached.

For live schedule import set AERODATABOX_RAPIDAPI_KEY on the server with an active AeroDataBox subscription on RapidAPI, then restart. Only the flight number and departure date go to the provider. No confirmation, link or file is sent. Without a key or matching schedule, retry or choose Enter manually. Scheduled times are editable and never inferred from an attachment.

### Location search

Run `npm run db:up` to apply the Trip Track place and activity type migration. Enable Places API (New) on a billing-enabled Google Cloud project. Restrict the server key to that API, set `GOOGLE_PLACES_API_KEY` in `.env.local` and restart Next.js. Set quotas before deployment. Autocomplete requests are billable individually. Only editors and owners can search. The app sends typed location queries to Google after a pause. Manual entry and flight import work without the key.

Select a suggestion to fill an editable location name and a Google Place ID. Editing the location clears the ID. The preview opens Google Maps. Existing reservations stay editable. New activities support Sightseeing, Entertainment, Shopping, Transportation and Other.

Trip Track dates use Trip day buttons and a calendar within the Trip range. Extend the Trip in its header before adding a day outside it. Hotel checkout defaults to the next day where available. Select a restaurant or hotel, choose its booking status, then set local times and add directly. Booking details are optional.

Selecting a Google suggestion makes an additional Place Details request for the IANA time zone, which can incur charges. Manually typed locations and unavailable lookups use the Trip zone. Imported flights use each airport’s own zone. No time zone selection is required.

## Itinerary timeline

Each flight has one card on departure day. The timeline marks both local times. Overnight arrivals and arrivals separated by an intervening event get a compact arrival marker that opens the same booking. Each hotel stay produces Check-in and Check-out cards. Both cards open the same Trip Track and private booking details. Editing or deleting either updates the whole booking. Other plans appear once. The day view sorts timed cards by actual instant, breaking ties by creation time. Unplaced untimed entries follow. Booking status filters apply to both endpoints.

Apply `20261223000100_flexible_timeline.sql` before running this version. Drag the grip on desktop or long-press it on touch screens. Drop before a card, at the end, on a date, or on Wishlist. Tap the grip or focus it and press Enter for the same actions and time-of-day choices. The plus between entries inherits the day and position for untimed additions. Morning, Afternoon and Evening start at midnight, noon and 18:00 local time. These labels never set a timestamp. Choose Hotel → Rest or Add rest on a check-in card to create a separate flexible stop with an optional estimated duration. The original stay stays intact. Moving a fixed plan to Wishlist stores its original schedule for restoration. Edit exact times explicitly. An undated hotel or flight can be placed as a single flexible stop before its schedule is known.

Moves save on release. If a save fails, the previous list returns. Retry network failures or refresh after a conflicting edit. A move never changes a booking status or attachment.

## White Liquid Glass with soft blue accents and optional weather

PR #9 uses a pure white canvas, translucent relief on widgets, soft blue actions and distinct blue tones for Booked and Pending. Booking references and ticket media keep opaque backing. Reduced motion, reduced transparency, forced colors and browsers without backdrop filtering have fallbacks.

Show weather uses [Google Weather API](https://developers.google.com/maps/documentation/weather/daily-forecast). Enable Weather API and allow it on the backend key. Set GOOGLE_WEATHER_API_KEY on the server, or allow Weather API on the existing server-only GOOGLE_PLACES_API_KEY. Never use the browser Maps key here. Restart the server. Set usage limits for billable calls.

For a saved Trip, the server verifies membership and loads the requested destination from the Trip. Only coordinates and forecast options go to Google. Each city gets ten local dates including today, daily low/high in °C and day/night precipitation probabilities when supplied. Japan and South Korea use a full-day forecast. When Google cannot supply the selected date, the server requests [Open-Meteo](https://open-meteo.com/) for up to 16 local days using only coordinates, time zone and forecast options. Days 11–16 go straight to Open-Meteo. Each city shows its source. The fallback displays the daily condition and maximum precipitation probability when present. Review [Open-Meteo terms](https://open-meteo.com/en/terms) before commercial deployment. Switching days reuses the open panel's data. Reopening refreshes it, as does an hour with the panel open. Missing or distant dates never borrow another day's forecast. Single-city Trips always use the saved city. Multi-city Trips show one row per visited destination in itinerary order. The panel uses location names and unique time-zone matches, separates flight endpoints by local date and includes hotel stays through checkout. Wishlist items and booking filters do not affect the forecast. If no destination can be matched, choose a city for that date. This choice stays in memory and clears on reload. No Trip data is changed.

## Sharing and collaboration

Run `npm run db:up` to apply `20261215000800_trip_access.sql` before starting the app. The migration adds random management handles for links, invitations and memberships. Keep APP_ORIGIN aligned with the deployment origin.

- **Trip options → Share** copies one single-use Editor invitation. If clipboard access fails, select and copy the displayed URL. Send it privately. Recipients sign in or create an account and tap Join Trip. They can edit Trip details and Trip Tracks, comment and see explicitly shared bookings.
- **Trip options → Members** lets the owner revoke unused invitations, remove members or change existing roles. Viewers can read shared bookings and comment. Only token digests are stored. Redact invitation paths from hosting logs and analytics.

## Trip Map

Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in .env.local to a dedicated browser key restricted to your development and production website origins and to Maps JavaScript API and Places API (New). Keep GOOGLE_PLACES_API_KEY server-only. Restart development or rebuild for deployment. Set `NEXT_PUBLIC_GOOGLE_MAP_ID` to a JavaScript map ID for production. Local testing defaults to DEMO_MAP_ID.

The daily map resolves selected Place IDs and searches for airports using three-letter codes. These Google requests can incur charges. The map does not send notes, credentials or booking details. Coordinates are reused in memory during the mounted itinerary. Typed stops without a Place ID stay on the timeline. Airport matches depend on provider results. Markers use Trip Track category icons. Hotels with a Place ID appear every day from check-in through checkout, including days with no timeline events. The booking filter applies to the entire stay. Stops at the same point share a marker and keep separate details. Without a key or on network failure, the itinerary remains editable. No database migration is required.

## Travel time

Enable Google Routes API in the backend project. Set GOOGLE_ROUTES_API_KEY in .env.local and restart Next.js, or allow Routes API on the existing server-side GOOGLE_PLACES_API_KEY. Never use the browser key here. Configure quotas and billing alerts. Each adjacent connection on the selected day or selected Travel to pair can trigger three Compute Routes calls. Retries and revisiting days can make additional calls. The shortest available trip time is selected by default. Expand the selected mode to compare alternatives. The browser remembers the chosen mode per connection. No shared itinerary update is needed.

The member-only POST /api/trips/{tripId}/routes accepts a local day and two saved track references (id, version, event). It checks both endpoints against that Trip and day. Airports use airport code searches. Times are estimates. Between fixed anchors, subtract all intervening stays and selected routes. Estimated durations substitute for missing end times. An unknown duration or route prevents a definitive result. The booking filter hides feasibility because it may omit intermediate stops. An untimed map origin uses current conditions. Past walking and driving queries use current conditions. Google transit schedules cover up to seven days back and 100 days ahead. Missing routes stay unavailable. See [Compute Routes](https://developers.google.com/maps/documentation/routes/reference/rest/v2/TopLevel/computeRoutes).
