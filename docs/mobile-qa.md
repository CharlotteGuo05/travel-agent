# Mobile release checks

The baseline is the merged daily weather release (d1adec7). This review uses fictional accounts and attachments. No production records are needed.

## Local results

The production build and 55 unit tests passed. All 47 browser cases passed across the three profiles, including the conflict, attachment and revocation checks. Both database runs passed on PostgreSQL 17. No physical device or hosted upload result is implied.

## Repeat locally

Use the [local setup](../README.md) with PostgreSQL 17 and Node 24. Install Playwright Chromium and WebKit. Run these from the repository root.

```sh
npm run check
bash supabase/tests/run.sh
npm run db:up
MOBILE_QA=1 TEST_AUTH=1 npm run test:e2e
```

The SQL check builds a fresh disposable database, applies all migrations through hotel rest, loads fixtures and verifies schema and access rules. A second database loads the same fixtures immediately before the Wishlist migration and verifies that every original track field survives the upgrade, then repeats the access checks. Upgrading a populated hosted database still requires a separate rehearsal.

## Coverage

- Desktop Chromium, Pixel 7 Chromium and iPhone 15 WebKit emulation exercise a 40-stop day. Open the last ticket, close it, switch dates and return. Disable backdrop blur and check card width and horizontal overflow.
- The owner invites a second account. The guest can download a shared file only while authorized. Reuse the same URL after removal and expect HTTP 404. Verify that private Gmail details stay hidden and a downgraded editor cannot write.
- Interrupt a save, edit the record from another account and retry the stale draft. Review the newer version and deliberately keep the draft. Reload to verify the saved title.
- Desktop also uploads 50 separate 2,000,000-byte files to one booking and checks rejection above the count and byte limits. A separate 100,000,000-byte file exercises chunk assembly and streaming. The phone profiles use a smaller shared download.
- Set MOBILE_QA=1 to include WebKit locally. The default CI runs Chromium. The WebKit project exercises a focused subset. Browser profiles do not reproduce physical keyboards, iOS home screen containers or carrier networks.

## Device sign-off

| Device                                     | Status  | Record before sign-off                                     |
| ------------------------------------------ | ------- | ---------------------------------------------------------- |
| Physical iPhone, Safari and Home Screen    | Pending | Model, iOS version, build, network, result                 |
| Physical Android, Chrome and installed app | Pending | Model, Android and Chrome versions, build, network, result |
| Hosted migration and upload                | Pending | Isolated database, snapshot, deployment, result            |

Use the [isolated preview setup](preview-readiness.md). Do not use a production database for the stress cases. For each phone, record the commit, browser version and any reproducible failure. Keep invitation URLs, credentials and tickets out of screenshots.

1. Install, launch, sign in and open the same long trip on both devices. Scroll quickly, change dates and return from a ticket. In portrait and landscape inspect the notch, home indicator, map controls, Wishlist and bottom navigation. Repeat with reduced transparency.
2. Type in the last editor field with the keyboard open. Verify that Save is reachable. Disconnect during saving, reconnect after a collaborator edits and verify the conflict choices. Confirm only the intended version survives refresh.
3. Open a shared attachment. Remove the member from the other phone. Check the old direct URL, Back and foreground resume. Confirm private files are never shown.
4. Exercise 50 synthetic files totaling 100 MB on the host, interrupt an upload, retry and download. Verify size and content. Check handling of one extra file and one extra byte.
5. Rehearse migrations on an isolated copy with fictional existing data. Compare trip counts, ordering, permissions and attachment reads before and after. Record rollback results.

Block sign-off on unauthorized reads, data loss, silent overwrites, failed uploads or inaccessible core controls. Record pending checks separately from failures.

## Production migration gate

Vercel Production must use the repository build command `npm run build` with system environment variables enabled. It runs a read-only database check before Next.js builds. Preview and local builds skip production access. Missing tables, incompatible planning columns, missing constraints, an absent Wishlist index or an unreachable database block the build. The check never runs migrations.

For every new migration, update `supabase/release-check.sql` and advance the filename in `scripts/check-production.mjs`. Apply reviewed migrations before releasing dependent code. If verification fails, keep the previous deployment active, check the database target and pending migrations, then rerun the build. Run `node --env-file=.env.local scripts/check-production.mjs --check` against the local test database to exercise the gate. CI verifies both a populated upgrade and a deliberately missing hotel_rest column in a disposable database.
