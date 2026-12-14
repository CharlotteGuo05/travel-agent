# Travel Agent

A mobile-first web app for planning trips with friends. This first PR provides a Next.js App Router shell and a working test pipeline. The home page is a placeholder. No account, database, map key or environment file is required.

## Run locally

Use Node.js 24 and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Edit `src/app/page.tsx` to try hot reload.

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
