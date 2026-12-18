# Current status and limitations

This is an early public source release of an existing basketball journal.
Source availability is not a promise of a managed service, audited security,
camera accuracy, or support for every browser.

- AI analysis and Training Crew are paused. The AI endpoints return HTTP 410.
- All registered users currently have product-feature access. Admin routes
  still require tier 21. Checkout and the billing portal are disabled. A legacy
  Stripe webhook remains for existing subscription events.
- Shot Tracker uses orange-ball color and trajectory heuristics. Lighting,
  background colors, occlusion, device movement, and rim calibration affect
  results. Use manual correction; do not treat counts as certified statistics.
- Games use local caches and a pending-sync queue. Training-session drafts and
  detailed session history include browser-local data. Not every local record
  is backed up across devices. Clearing site storage can lose local-only data.
- Public avatar/team-logo storage makes uploaded objects publicly retrievable.
- The source SQL is a bootstrap baseline plus incremental update scripts, not a
  complete automated replica of the hosted production environment.
- Browser/device end-to-end acceptance and an independent security audit are
  outside the preparation checks for this release.

## Verification baseline

The cleanup baseline passed TypeScript checking and a Next.js production build.
The public suite now contains 88 tests after removal of the obsolete migration
credential test and the private-project Firebase-lockdown test.

Full-project ESLint has 14 existing errors in React effect/purity usage and
explicit `any` types. It also reports existing warnings. Generated Workbox
files and local release output are excluded. These checks are not claimed as passing. The initial CI
runs tests, type checking, and a build; lint remains a documented local check
until the existing backlog is addressed.
