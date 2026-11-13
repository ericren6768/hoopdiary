# Contributing to HoopDiary

Thanks for helping players keep a useful record of their basketball journey.

## Before you start

- Use Issues for reproducible bugs and focused feature proposals.
- Discuss changes to authentication, data ownership, camera tracking, or product
  access before a large implementation.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
- Contributions must be yours to share under AGPL-3.0-only. Do not submit private
  user data, unlicensed images, copied proprietary code, or production credentials.

## Development

Follow [the setup guide](docs/SELF_HOSTING.md). Use a separate development
Supabase project and fictional player data. Do not connect a test branch to the
hosted application's production database.

Next.js 16 APIs can differ from earlier releases. Read the relevant bundled
guide in `node_modules/next/dist/docs/` before changing framework code.

Keep changes focused. Preserve ownership checks, pending game synchronization,
local drafts, and manual correction of tracked shots. Test touch interactions,
safe-area spacing, and recovery from denied camera permissions when relevant.

## Before submitting a pull request

```sh
npm test
npm run typecheck
npm run build
npm run lint
```

The initial public snapshot has pre-existing lint errors; see
[KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md). Report the checks you ran and
any failures honestly. Do not suppress lint rules across the project to hide a
failure. Add tests when they verify meaningful changed behavior.

For camera changes, state the browser and physical device used. Desktop
emulation does not establish accuracy on a phone. For database changes, include
reviewable SQL and verify access as two different users.

Describe the problem, the resulting behavior, and verification in the PR. Use
sanitized screenshots only. Avoid unrelated refactoring and generated files.

## Community expectations

Be respectful, specific, and constructive. No harassment or disclosure of other
people's personal information. Maintainers may remove abusive content or close
out-of-scope requests. There is no guaranteed response or release schedule.
