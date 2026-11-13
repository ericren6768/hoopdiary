# HoopDiary

**Track every rep. Own your game.**

A mobile-first basketball journal for recording games, shot charts, training,
and the progress that builds across a season. Built with Next.js and Supabase.

[Hosted app](https://hoopdiary.com) ·
[Self-hosting](docs/SELF_HOSTING.md) · [Contributing](CONTRIBUTING.md)

## What you can do

- Record shots, makes/misses, assists, rebounds, turnovers, steals, and blocks.
- Review box scores, shot charts, density maps, and game summaries.
- Organize seasons, teams, opponents, and personal game notes.
- Build daily drill plans and keep training-session history.
- Try experimental camera-based shot tracking with rim calibration and manual correction.
- Keep a player profile and injury notes, and share game summaries.
- Install the app as a PWA on supported browsers and devices.

HoopDiary is a player journal, not an official scoring or medical system.
Camera tracking is experimental and depends on the device and environment.

## Current status

All registered users can use the current product features. Administrator access
remains restricted. AI analysis and Training Crew are paused; their endpoints
or feature guards remain in the source. New subscription checkout and the
billing portal are disabled. An optional legacy Stripe webhook remains.

See [known limitations](docs/KNOWN_LIMITATIONS.md) for local-only data, camera
accuracy, offline behavior, and the existing lint backlog. Proposed AI services
and coaching marketplaces are not active capabilities of this release.

## Quick start

Use Node.js 24 LTS and your own development Supabase project.

~~~sh
npm ci
cp .env.example .env.local
# Replace the Supabase placeholders with your own project values.
npm run dev
~~~

On PowerShell, use Copy-Item .env.example .env.local instead of cp if preferred.
Open http://localhost:3000. Do not copy production credentials or test against
another operator's database. The example values cannot authenticate real users.

Set up tables, Auth redirects, and Storage access policies using the
[complete self-hosting guide](docs/SELF_HOSTING.md) before expecting a functional
backend. No demo account or production data is included.

## Stack and code map

| Area | Implementation |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| Styling | Tailwind CSS 4, dark mobile-first UI, local Inter fonts |
| Backend | Supabase Auth, PostgreSQL, Storage, ownership-based RLS |
| Camera | Browser video/canvas, orange-ball detection and trajectory heuristics |
| Optional integrations | Resend, Stripe webhook, Vercel Analytics/Speed Insights |
| src/app | Pages and server route handlers |
| src/lib | Game persistence, local caches, training, auth helpers, vision logic |
| src/components / src/hooks | Reusable UI, camera, voice, wake lock, session state |
| scripts / tests | Schema and SQL updates, tooling, Node test suites |

Firebase is no longer an application dependency. Deny-all legacy Firebase rules
are retained to prevent accidentally reopening old client access. Existing
compatibility columns in the schema do not provide access to any old database.

## Development checks

~~~sh
npm test
npm run typecheck
npm run build
npm run lint
~~~

Tests, type checking, and production build are the initial CI gates. Full-project
lint currently has documented pre-existing errors; this release does not claim a
clean lint baseline. Read the relevant bundled Next.js guide under
node_modules/next/dist/docs/ before changing framework code.

## Contributing and security

Focused bug reports and pull requests are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) and use fictional data in examples. Report
vulnerabilities privately using [SECURITY.md](SECURITY.md), not public Issues.

## License and assets

Source code is licensed under **AGPL-3.0-only**. See [LICENSE](LICENSE) and
[NOTICE.md](NOTICE.md). Modified versions offered over a network must provide
the corresponding source to their users under the license's terms. Keep a
visible source link pointing to the deployed version's public source.

The public snapshot replaces unverified marketing imagery with simple geometric
artwork and excludes player screenshots, production secrets, user records,
internal business plans, and private development history. The hosted service,
its user data, domains, and accounts are separate from the source release.

[App overview](docs/APP_OVERVIEW.md) · [Publishing guide](docs/PUBLISHING.md)
