# Travel Agent

A mobile-first web app for planning trips with friends. The home page is an interactive design preview with fictional data. Try the date selector, add a temporary Trip Track, or switch to Me. Refreshing resets sample Trip Tracks. The Trip preview works without credentials. Me uses real local accounts and a database.

## Run locally

Use Node.js 24 and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Edit `src/features/preview/demo.tsx` to try hot reload.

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
- For a hosted deployment configure a trusted server-side DATABASE_URL, the exact HTTPS APP_ORIGIN and a persistent USER_ID_KEY (32 random bytes encoded as 64 hex digits). Never expose these through NEXT_PUBLIC variables. Use a separate key and database per environment. Apply both migrations before enabling auth.
- The independent session cookie lasts 30 days, renewed on use. The session table stores a digest. Private UserIDs are encrypted for owner retrieval. Rate limits use shared PostgreSQL counters (10 creations and 20 login attempts per minute per source). Outside Vercel, clients share the local bucket.

## Verify a change

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The check runs Prettier, ESLint, strict TypeScript with generated Next.js types, Vitest and a production build. Run it again after changing source files. Playwright starts that build on port 3100 and checks desktop and emulated mobile layouts. On Linux, use `npx playwright install --with-deps chromium` if browser libraries are missing.

After `npm run db:up`, run `TEST_AUTH=1 npm run test:e2e` to include sign-in tests. They create test accounts. Use a local development database only.

Use `npm run format` to apply formatting, `npm test` for unit tests, and `npm run start` to serve an existing production build. CI runs the full sequence for pull requests to main and pushes to main.

## Contributing

See [AGENTS.md](AGENTS.md) for terminology, branch conventions and review expectations.

## Database checks

With Docker running, use `bash supabase/tests/run.sh` from the repository root. The script starts an isolated PostgreSQL 17 container, creates stand-ins for Supabase roles, applies migrations in filename order, loads fictional fixtures, runs SQL assertions and removes the container. No Supabase account or environment variables are needed. The web preview still uses in-memory data.

See [database notes](supabase/README.md) for access rules, migration boundaries and expected write behavior.
