# Travel Agent

## Product language

- A **Trip** is one journey. The **Trip List Page** shows multiple Trips.
- A **Trip Detail Page** displays one Trip. It has no separate database identity.
- A **Trip Track** is one flight, hotel, restaurant, reservation or activity within a Trip. Use Trip, TripDetailPage and TripTrack in code.
- A **UserID** is a private sign-in credential. Only display names are public.

## Implementation

- Keep routes in `src/app`, reusable controls in `src/components/ui`, domain code in `src/features` and server-only integrations in `src/lib/server`. Add folders when used.
- Use strict TypeScript and npm. Keep the lockfile in sync. Test mobile layouts and accessible controls.
- Keep sample Trips and Trip Tracks in tests only. Show an empty state when there is no real data.
- This repository is public. Use fictional fixtures. Never commit credentials, real tickets, private documents or personal itineraries.

## Delivery

- Branch from current main for one scoped change. Use Conventional Commits. Never push directly to main.
- Run `npm run check` and `npm run test:e2e` as described in README.md. Add unit tests in `tests/unit` and browser tests in `tests/e2e`.
- Open an English PR describing scope, test results, review steps, limitations and any migrations. Include screenshots for UI work when available.
- Apply review fixes on the same branch. Wait for owner review and explicit merge authorization.
