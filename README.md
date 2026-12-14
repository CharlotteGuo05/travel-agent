# Travel Agent

A mobile-first web app for planning trips with friends. The home page is an interactive design preview with fictional data. Try the date selector, add a temporary Trip Track, or switch to Me. Refreshing resets the preview. No account, database, map key or environment file is required.

## Run locally

Use Node.js 24 and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Edit `src/features/preview/demo.tsx` to try hot reload.

## Verify a change

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The check runs Prettier, ESLint, strict TypeScript with generated Next.js types, Vitest and a production build. Run it again after changing source files. Playwright starts that build on port 3100 and checks desktop and emulated mobile layouts. On Linux, use `npx playwright install --with-deps chromium` if browser libraries are missing.

Use `npm run format` to apply formatting, `npm test` for unit tests, and `npm run start` to serve an existing production build. CI runs the full sequence for pull requests to main and pushes to main.

## Contributing

See [AGENTS.md](AGENTS.md) for terminology, branch conventions and review expectations.

## Database checks

With Docker running, use `bash supabase/tests/run.sh` from the repository root. The script starts an isolated PostgreSQL 17 container, creates stand-ins for Supabase roles, applies migrations in filename order, loads fictional fixtures, runs SQL assertions and removes the container. No Supabase account or environment variables are needed. The web preview still uses in-memory data.

See [database notes](supabase/README.md) for access rules, migration boundaries and expected write behavior.
