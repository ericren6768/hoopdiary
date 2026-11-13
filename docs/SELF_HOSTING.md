# Self-hosting HoopDiary

Use a new development Supabase project. This repository does not include the
hosted application's database, users, buckets, OAuth credentials, or secrets.

## 1. Install and configure

Use Node.js 24 LTS and npm. From the repository root:

```sh
npm ci
```

Copy `.env.example` to `.env.local` (`cp` on macOS/Linux or `Copy-Item` in
PowerShell). Replace the three Supabase placeholders with values from your own
project. Set `NEXT_PUBLIC_BASE_URL=http://localhost:3000` for development.

The client accepts the public key through the legacy variable name
`NEXT_PUBLIC_SUPABASE_ANON_KEY`. Use an anon or compatible publishable key there.
`SUPABASE_SERVICE_ROLE_KEY` is privileged and must remain server-only. Never use
the hosted application's production keys, even when testing a fork.

## 2. Bootstrap the database

Review `scripts/schema.sql` and run it once in the SQL Editor of a **fresh**
Supabase project. It contains tables and RLS policies. It is not an idempotent
migration runner: existing policies may cause a second run to fail. The other
SQL files are incremental updates for older databases; do not blindly run every
file after the baseline or against production.

Verify Data API table grants and RLS with two separate test users. Project
defaults can differ; a table existing in Postgres does not prove it is exposed
correctly through the Data API. Do not solve a client permission problem by
granting unrestricted access or disabling RLS. Tier writes and admin audit
records must remain privileged server operations.

See [the schema reference](supabase-schema.md) and
[Supabase API security](https://supabase.com/docs/guides/api/securing-your-api).
The SQL baseline does not configure Auth providers or Storage policies.

## 3. Authentication

In Supabase Auth URL Configuration, use your app's base URL as the Site URL and
allow the URLs used by your deployment, including:

- `http://localhost:3000/dashboard`
- `http://localhost:3000/reset-password`
- Corresponding HTTPS URLs for production; add other intended `next` routes
  explicitly when using Google sign-in from a deep link.

Email/password authentication is sufficient to start. For Google sign-in,
configure a Google OAuth application and the Google provider in your own
Supabase project. Never commit its client secret. Test sign-up, confirmation,
sign-in, password recovery, and sign-out against your own project.

## 4. Storage

Create public `avatars` and `team-logos` buckets. Public reads are intentional;
only upload images suitable for public access. Application paths are under a
user-ID folder. Configure INSERT, SELECT, UPDATE, and DELETE policies so an
authenticated user can modify only their own folder, for example by checking
both the bucket ID and `(storage.foldername(name))[1] = auth.uid()::text`.
UPDATE needs both ownership selection and a matching new-row check. Upserts
need SELECT and UPDATE as well as INSERT.

Verify that user A cannot overwrite or delete user B's files. Configure allowed
image MIME types and size limits suitable for your service. See
[Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control).

## 5. Run and verify

```sh
npm run dev
npm test
npm run typecheck
npm run build
npm start
```

Open `http://localhost:3000`. Build-only placeholders in `.env.example` and CI
do not create a functional backend. Real authentication requires your own
configured project. See [known limitations](KNOWN_LIMITATIONS.md) for the lint
baseline and device-testing limits.

The production server uses the manual `public/sw.js`. The `next-pwa` wrapper is
retained from the hosted app, but the current default Turbopack build does not
run its Webpack integration. Do not assume all pages are cached for offline use
or switch bundlers without checking service-worker output.

## 6. Optional services

**Feedback email:** database feedback works without Resend. To send notifications,
set all of `RESEND_API_KEY`, `FEEDBACK_EMAIL_FROM`, and `FEEDBACK_EMAIL_TO`. Use
a sender domain verified in your own Resend account. No email is sent when any
of these is absent. Existing deployments enabling email must add the two new
sender/recipient variables.

**Stripe:** checkout and the billing portal are disabled. The retained webhook
is optional; without both Stripe secrets it returns HTTP 503. Only configure
it if intentionally maintaining existing subscriptions, using your own keys,
webhook signing secret, and approved price IDs. This does not reactivate
checkout or plan-based product restrictions.

**LAN testing:** set `DEV_ALLOWED_ORIGINS` to a comma-separated list of your own
development hosts if needed. A phone accessing an HTTP LAN address may not get
camera access; use an appropriate HTTPS setup for physical-device tests.

## 7. Before deploying an independent service

Set production environment variables in the hosting provider, not Git. This is
a Next.js server application with API routes, not a static-only export.
Rebuild after changing `NEXT_PUBLIC_*` variables. Use HTTPS and verify the
Supabase image hostname in the generated Next.js configuration.

Set `NEXT_PUBLIC_SOURCE_URL` to a public URL containing the corresponding
source for the deployed version. Keep the app's source-code link visible and
update the source repository when deploying modifications, as required by the
AGPL. Do not point it at a private repository.

Review and replace hosted-project references before operating a fork:

- `src/app/layout.tsx`: metadata base URL
- `src/app/page.tsx`: canonical URL and social metadata
- `public/robots.txt` and `public/sitemap.xml`: public site URLs
- `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, and `SECURITY.md`:
  service identity, contact addresses, and terms appropriate to your service
- Vercel Analytics/Speed Insights and any other external integrations:
  assess whether to enable them and describe actual processing accurately

The included hosted-service policies are not a legal template for your own
service. The source license and hosted-service terms address different things.
Make any fork terms consistent with users' rights under the code license.

No production database, deployment, repository visibility, or remote settings
are changed by following the local preparation workflow.
