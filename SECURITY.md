# Security policy

## Reporting a vulnerability

Do not publish exploitable details, access tokens, user records, or credentials
in a public Issue or pull request.

Use GitHub's **Security → Report a vulnerability** for this repository when
private vulnerability reporting is enabled. If that option is unavailable,
contact [support@hoopdiary.com](mailto:support@hoopdiary.com). Fork maintainers
must replace this contact with an address they control.

Include the affected commit, reproduction steps using your own test accounts,
expected impact, and a redacted proof of concept. Do not access or alter other
users' data, disrupt the hosted service, or send real secrets as evidence.
No response-time commitment or bug-bounty program is implied.

## Supported versions

Security fixes target the latest main-branch source. Older snapshots and
third-party deployments do not have a separate support commitment.

## Deployment responsibilities

- Use your own Supabase project, OAuth app, storage buckets, email provider, and
  deployment credentials.
- Supabase service-role keys bypass RLS. Keep them on the server and out of
  `NEXT_PUBLIC_*` variables, browser bundles, screenshots, logs, and commits.
- A public Supabase client key is not an authorization boundary. Review RLS,
  grants, server API checks, and Storage policies for your deployment.
- The dashboard proxy's fast path checks cookie presence; privileged APIs must
  independently verify the user. Do not treat the proxy as API authorization.
- Public avatar and team-logo buckets publish their objects. Use only images
  appropriate for public access and limit writes to the owning user folder.
- Use HTTPS. Camera access on a phone generally requires a secure context.
- In-memory rate limits do not coordinate across server instances. Configure
  additional abuse protection for a public deployment.

If a credential is exposed, revoke or rotate it first. Deleting a file or
adding it to `.gitignore` does not remove it from earlier commits. Coordinate
any history cleanup with all collaborators. See
[GitHub's sensitive-data guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

This repository has not received an independent security audit.
