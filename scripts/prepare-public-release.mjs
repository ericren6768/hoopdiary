// Create a reviewed source snapshot without copying Git history or local data.
// Run after npm ci. Next.js supplies the sharp dependency used to render SVGs.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const name = process.argv[2] ?? 'hoopdiary-open-source'
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('Use a simple lowercase folder name')
const output = path.join(root, 'dist', name)
try {
  await fs.lstat(output)
  throw new Error(`Refusing to overwrite an existing release: ${output}`)
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

const rootFiles = [
  '.gitignore', '.env.example', 'AGENTS.md', 'README.md',
  'LICENSE', 'NOTICE.md', 'CONTRIBUTING.md', 'SECURITY.md',
  'package.json', 'package-lock.json', 'tsconfig.json', 'next.config.ts',
  'eslint.config.mjs', 'postcss.config.mjs', 'firebase.json',
  'firestore.rules', 'firestore.indexes.json', 'storage.rules',
]
const publicDocs = new Set([
  'docs/supabase-schema.md', 'docs/SELF_HOSTING.md', 'docs/KNOWN_LIMITATIONS.md',
  'docs/APP_OVERVIEW.md', 'docs/GITHUB_DESCRIPTION.md', 'docs/PUBLISHING.md',
])
const rejected = new Set([
  '.github/workflows/supabase-keepalive.yml',
  'public/icon-192.png', 'public/icon-512.png', 'public/login-hero.jpg',
  'public/file.svg', 'public/globe.svg', 'public/next.svg',
  'public/vercel.svg', 'public/window.svg',
  'scripts/migrate-to-supabase.ts', 'scripts/migrate-userprofiles.ts',
  'scripts/recover-shot-times.ts',
])

const copied = []
async function copy(relative) {
  const normalized = relative.split(path.sep).join('/')
  if (rejected.has(normalized) || normalized.startsWith('public/screenshots/')) return
  const base = path.basename(relative)
  if (base.startsWith('.') && !rootFiles.includes(normalized) && normalized !== '.github') return
  if (/\.(?:pem|key|p12|pfx|db|dump|backup|tsbuildinfo|log)$/i.test(base)) return
  if (/(?:service[-_]?account|credentials)/i.test(base)) return
  if (/^(?:workbox-|swe-worker-)/.test(base) || base.endsWith('.map')) return
  const source = path.join(root, relative)
  const stat = await fs.lstat(source)
  if (stat.isSymbolicLink()) throw new Error(`Refusing to copy symlink: ${normalized}`)
  if (stat.isDirectory()) {
    for (const entry of (await fs.readdir(source)).sort()) await copy(path.join(relative, entry))
  } else if (stat.isFile()) {
    if (normalized.startsWith('docs/') && !publicDocs.has(normalized)) return
    // Restrict recursive copying to source/document formats and reviewed assets.
    if (!rootFiles.includes(normalized) && !/\.(?:ts|tsx|mjs|js|css|json|sql|sh|md|yml|yaml|xml|txt|svg)$/i.test(base)) return
    const destination = path.join(output, relative)
    await fs.mkdir(path.dirname(destination), { recursive: true })
    await fs.copyFile(source, destination)
    copied.push(normalized)
  }
}

for (const file of rootFiles) await fs.access(path.join(root, file))
await fs.mkdir(output, { recursive: true })
for (const file of rootFiles) await copy(file)
for (const directory of ['src', 'tests', 'scripts', 'docs', 'public', '.github']) await copy(directory)

// Remove the old screenshot gallery and its now-unused drag state from the copy.
const landingPath = path.join(output, 'src/components/LandingPage.tsx')
let landing = await fs.readFile(landingPath, 'utf8')
const stateStart = landing.indexOf('  const screenshotRef')
const stateEnd = landing.indexOf('  useEffect(', stateStart)
if (stateStart >= 0) {
  if (stateEnd < stateStart) throw new Error('Screenshot state boundary changed; review export')
  landing = landing.slice(0, stateStart) + landing.slice(stateEnd)
  landing = landing.replace('useEffect, useState, useRef', 'useEffect, useState')
}
const galleryStart = landing.indexOf('        {/* Screenshots */}')
const galleryEnd = landing.indexOf('        {/* FAQ */}', galleryStart)
if (galleryStart >= 0) {
  if (galleryEnd < galleryStart) throw new Error('Screenshot gallery boundary changed; review export')
  landing = landing.slice(0, galleryStart) + landing.slice(galleryEnd)
}
if (landing.includes('/screenshots/')) throw new Error('Unreviewed screenshot reference remains')
await fs.writeFile(landingPath, landing)

const require = createRequire(import.meta.url)
const sharp = require('sharp')
const ball = path.join(root, 'public/open-source/ball.svg')
const court = path.join(root, 'public/open-source/court.svg')
for (const size of [192, 512]) {
  await sharp(ball).resize(size, size).png().toFile(path.join(output, `public/icon-${size}.png`))
}
await sharp(court).resize(960, 1600).jpeg({ quality: 90 }).toFile(path.join(output, 'public/login-hero.jpg'))

console.log(`Prepared ${copied.length} source files plus 3 replacement assets in ${output}`)
console.log('No .git directory, local environment, original marketing imagery, or internal plans were copied.')
console.log('Review the snapshot and docs/PUBLISHING.md before initializing a new public repository.')
