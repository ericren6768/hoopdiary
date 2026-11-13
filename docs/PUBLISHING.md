# Preparing a public repository

## Publish the reviewed snapshot

The recommended first public release is a new repository created from the
reviewed source snapshot, without private development history. Do not make an
existing private repository public simply because its latest `.gitignore`
looks correct: tracked files and earlier commits are unaffected by ignore rules.

From the maintainer's working project after installing dependencies:

```sh
node scripts/prepare-public-release.mjs
```

This creates `dist/hoopdiary-open-source/` and refuses to overwrite an existing
directory. It uses an explicit file/directory allowlist, skips local state and
internal plans, and renders replacement assets from the included SVGs. Review
the output before use. To prepare another copy, pass a new simple folder name.

The snapshot excludes:

- `.git/` and all private development history
- `.env.local`, migration environment files, credentials, and service accounts
- Firebase project bindings, deployment configuration, rules, indexes, and the
  obsolete legacy-lockdown test
- `CLAUDE.md`, local agent state, captures, audit notes, and local databases
- Internal business-model PRD and historical implementation plans/specs
- The original screenshots, player avatar, login imagery, and original icons
- The hosted project's Supabase keepalive workflow
- Dependency folders, build output, generated workers, logs, and caches

It keeps application code, tests, schema/SQL updates, public documentation,
issue/PR templates, and a secret-free CI build.
The screenshot gallery is removed from the public landing-page copy so there
are no missing screenshots or claims that replacement drawings are real UI.

## Verify before the first commit

1. Read README, NOTICE, LICENSE, SECURITY, and the self-hosting guide.
2. Confirm every file in the snapshot is intended for public redistribution.
3. Run a reputable secret scanner on the exact snapshot and, if retaining any
   history, on all refs as well. Pattern matching alone cannot prove absence of
   secrets or personal data. Rotate any exposed credential before cleanup.
4. Use fictional data; inspect all binary assets and any release attachments.
5. Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build` with only
   your own development configuration. Record the documented lint backlog.
6. Confirm app branding and the visible source link are correct. Configure
   `NEXT_PUBLIC_SOURCE_URL` to the public corresponding source for deployment.

## Initialize a new Git history

Run these commands **inside the reviewed snapshot**, not the private working
repository. Use your actual new public repository URL in the final command.

```sh
git init -b main
git add .
git diff --cached --stat
git diff --cached --name-only
git diff --cached --check
# Inspect the complete staged diff locally for secrets and private information.
git commit -m "Initial public source release"
git remote add origin <YOUR_NEW_PUBLIC_REPOSITORY_URL>
git push -u origin main
```

Choose a public author identity before committing. If you want email privacy,
configure the verified GitHub noreply address shown in your account's email
settings. Do not guess that address or rewrite old commits just to change it.

## GitHub settings and introduction

- Copy the About text, website, topics, and release description from
  [GITHUB_DESCRIPTION.md](GITHUB_DESCRIPTION.md).
- Enable Issues, private vulnerability reporting, secret scanning/push
  protection where available, and dependency alerts.
- Require review and passing CI for the main branch when practical.
- Review Actions permissions and use repository secrets for any optional
  deployment workflow. The default CI does not need production secrets.
- Publish a release only after verification, with the reviewed source archive.
- Never upload database exports, environment files, raw logs, private screenshots,
  or original development backups as release attachments.

Creating the snapshot does not create a GitHub repository, upload files, change
visibility, rewrite history, deploy an app, or configure account settings.

## Further reading

- [GitHub: removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- [AGPL-3.0 text and requirements](https://www.gnu.org/licenses/agpl-3.0.html)
