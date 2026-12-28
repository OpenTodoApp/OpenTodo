#!/usr/bin/env node
// Sends the browser extension (OpenTodo Capture) of a final release to addons.mozilla.org and the
// Chrome Web Store, when its version is newer than what each store already has (RELEASING.md).
//
//   node scripts/release/extension-stores.mjs v1.33.0 dist/
//
// `dist/` holds the release's opentodo-browser-extension-firefox.zip and -chrome.zip (the CI
// artifact of the `extension` job). The version is extension/manifest.src.json's, which the
// extension versions on its own; a release whose extension did not change sends nothing.
//
// - addons.mozilla.org (API v5, https://mozilla.github.io/addons-server/topics/api/): a JWT
//   (HS256, at most five minutes) from AMO_JWT_ISSUER and AMO_JWT_SECRET. Reads the add-on's
//   listed versions, uploads the Firefox zip to the listed channel, waits for validation, then
//   creates the version for Firefox desktop only, with the version's extension/CHANGELOG.md
//   section as release notes and extension/store/privacy.md as notes for the reviewer.
// - Chrome Web Store (API v2, https://developer.chrome.com/docs/webstore/using-api): a service
//   account added to the publisher in the Developer Dashboard, its key in
//   CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON, the publisher's ID in CHROME_WEBSTORE_PUBLISHER_ID.
//   Reads the item's status, uploads the Chrome zip, waits for it, then publishes it (review
//   first; the store's own visibility settings stay).
//
// A store never fails the release: missing secrets, a version the store already has or reviews,
// and any refusal end in a `::warning::` or `::notice::` and exit 0. Each store is independent.
// No dependency. Tests: node --test scripts/release/extension-stores.test.mjs (make repo-check).

import { createHmac, randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { accessToken, finalVersion } from './play-upload.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const CHROME_ITEM = 'aohlkamgjanbbmkobfhhemdbliadlned'
export const CHROME_SCOPE = 'https://www.googleapis.com/auth/chromewebstore'
export const AMO_API = 'https://addons.mozilla.org'
export const CHROME_API = 'https://chromewebstore.googleapis.com'
const POLL_MS = 5000
const POLL_LIMIT_MS = 10 * 60 * 1000

/** -1, 0 or 1 comparing dotted numeric versions ('0.10.0' > '0.9.2'). */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number)
  const pb = String(b).split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

/** The highest of `versions` (empty strings and undefined left out), or ''. */
export function highest(versions) {
  return versions.filter(Boolean).reduce((m, v) => (!m || compareVersions(v, m) > 0 ? v : m), '')
}

/** The extension/CHANGELOG.md section of `version` ("## 0.8.1 - 2026-12-28") as plain text. */
export function extensionNotes(changelog, version) {
  const lines = changelog.split('\n')
  const start = lines.findIndex((l) => new RegExp(`^## \\[?v?${version.replaceAll('.', '\\.')}(?![.\\d])`).test(l))
  if (start < 0) throw new Error(`no section for ${version} in extension/CHANGELOG.md`)
  const body = []
  for (const l of lines.slice(start + 1)) {
    if (/^## /.test(l)) break
    body.push(l)
  }
  const text = body
    .join('\n')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*[-*] +/gm, '• ')
    .trim()
  if (!text) throw new Error(`the section for ${version} in extension/CHANGELOG.md is empty`)
  return text
}

/** Notes for AMO's reviewer: where the source is, then extension/store/privacy.md. */
export function reviewerNotes(privacy, tag) {
  return `The package is the source as it is: no bundler, no minification, no remote code. Source: https://github.com/OpenTodoApp/OpenTodo/tree/${tag}/extension (built by extension/build.mjs).\n\n${privacy.trim()}`
}

const b64url = (b) => Buffer.from(b).toString('base64url')

/** The Authorization header value for AMO: a fresh HS256 JWT valid for one minute. */
export function amoAuth(issuer, secret, now = Date.now(), jti = randomUUID()) {
  const iat = Math.floor(now / 1000)
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({ iss: issuer, jti, iat, exp: iat + 60 }))
  const sig = createHmac('sha256', secret).update(`${head}.${claims}`).digest()
  return `JWT ${head}.${claims}.${b64url(sig)}`
}

async function request(fetchImpl, what, url, init) {
  const res = await fetchImpl(url, init)
  const text = await res.text()
  if (!res.ok) throw new Error(`${what} refused (${res.status}): ${text.slice(0, 500)}`)
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`${what}: the answer is not JSON`)
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Sends `zip` to addons.mozilla.org as listed version `version` of add-on `guid`.
 * Returns `{skipped: reason}` or `{submitted: version}`; throws when AMO refuses.
 */
export async function firefox({ version, zip, guid, issuer, secret, notes, approval, fetchImpl = fetch, sleep = wait, api = AMO_API, log = defaultLog, now = Date.now }) {
  if (!issuer || !secret) {
    log('warning', 'AMO_JWT_ISSUER or AMO_JWT_SECRET is not set: the extension is not sent to addons.mozilla.org')
    return { skipped: 'no credentials' }
  }
  if (!existsSync(zip)) {
    log('warning', `no Firefox package (${zip}): the extension is not sent to addons.mozilla.org`)
    return { skipped: 'no package' }
  }
  const auth = () => ({ authorization: amoAuth(issuer, secret, now()) })
  const addon = `${api}/api/v5/addons/addon/${encodeURIComponent(guid)}`
  const list = await request(fetchImpl, 'reading the add-on versions', `${addon}/versions/?filter=all_without_unlisted&page_size=50`, { headers: auth() })
  const store = highest((list.results ?? []).map((v) => v.version))
  if (store && compareVersions(store, version) >= 0) {
    log('notice', `addons.mozilla.org already has ${store} (reviewed or waiting for review): ${version} is not sent`)
    return { skipped: `store has ${store}` }
  }
  const form = new FormData()
  form.set('upload', new Blob([readFileSync(zip)], { type: 'application/zip' }), `opentodo-capture-${version}.zip`)
  form.set('channel', 'listed')
  let up = await request(fetchImpl, 'uploading the Firefox package', `${api}/api/v5/addons/upload/`, { method: 'POST', headers: auth(), body: form })
  const started = now()
  while (!up.processed) {
    if (now() - started > POLL_LIMIT_MS) throw new Error('addons.mozilla.org did not validate the package within 10 minutes')
    await sleep(POLL_MS)
    up = await request(fetchImpl, 'reading the upload', `${api}/api/v5/addons/upload/${encodeURIComponent(up.uuid)}/`, { headers: auth() })
  }
  if (!up.valid) {
    const errors = (up.validation?.messages ?? []).filter((m) => m.type === 'error').map((m) => m.message)
    throw new Error(`addons.mozilla.org found the package invalid: ${errors.join('; ') || 'no message'}`)
  }
  if (up.version && up.version !== version) throw new Error(`the Firefox package is ${up.version}, the manifest says ${version}`)
  const created = await request(fetchImpl, 'creating the version', `${addon}/versions/`, {
    method: 'POST',
    headers: { ...auth(), 'content-type': 'application/json' },
    // Firefox desktop only: the extension is not offered for Firefox for Android.
    body: JSON.stringify({ upload: up.uuid, compatibility: ['firefox'], release_notes: { 'en-US': notes }, approval_notes: approval }),
  })
  log('notice', `${version} sent to addons.mozilla.org (version ${created.id ?? '?'}), waiting for review`)
  return { submitted: version }
}

/**
 * Sends `zip` to the Chrome Web Store item `item` of publisher `publisher` and publishes it
 * (after review). Returns `{skipped: reason}` or `{submitted: version, state}`; throws when the
 * store refuses.
 */
export async function chrome({ version, zip, credentials, publisher, item = CHROME_ITEM, fetchImpl = fetch, sleep = wait, api = CHROME_API, log = defaultLog, now = Date.now }) {
  if (!credentials || !publisher) {
    log('warning', 'CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON or CHROME_WEBSTORE_PUBLISHER_ID is not set: the extension is not sent to the Chrome Web Store')
    return { skipped: 'no credentials' }
  }
  if (!existsSync(zip)) {
    log('warning', `no Chrome package (${zip}): the extension is not sent to the Chrome Web Store`)
    return { skipped: 'no package' }
  }
  let account
  try {
    // JSON.parse quotes the start of what it read: never let a pasted key reach the log.
    account = JSON.parse(credentials)
  } catch {
    throw new Error('CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON is not valid JSON')
  }
  const token = await accessToken(account, fetchImpl, now(), CHROME_SCOPE)
  const headers = { authorization: `Bearer ${token}` }
  const name = `publishers/${encodeURIComponent(publisher)}/items/${encodeURIComponent(item)}`
  const status = () => request(fetchImpl, 'reading the item status', `${api}/v2/${name}:fetchStatus`, { headers })
  const st = await status()
  const sub = st.submittedItemRevisionStatus
  const versionsOf = (rev) => (rev?.distributionChannels ?? []).map((c) => c.crxVersion)
  if (sub?.state === 'PENDING_REVIEW') {
    log('warning', `the Chrome Web Store is still reviewing ${highest(versionsOf(sub)) || 'an earlier version'}: ${version} is not sent (send it from the Developer Dashboard once that review ends)`)
    return { skipped: 'review pending' }
  }
  const live = ['REJECTED', 'CANCELLED'].includes(sub?.state) ? [] : versionsOf(sub)
  const store = highest([...versionsOf(st.publishedItemRevisionStatus), ...live])
  if (store && compareVersions(store, version) >= 0) {
    log('notice', `the Chrome Web Store already has ${store}: ${version} is not sent`)
    return { skipped: `store has ${store}` }
  }
  const up = await request(fetchImpl, 'uploading the Chrome package', `${api}/upload/v2/${name}:upload`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/zip' },
    body: readFileSync(zip),
  })
  let state = up.uploadState
  const started = now()
  while (state === 'IN_PROGRESS') {
    if (now() - started > POLL_LIMIT_MS) throw new Error('the Chrome Web Store did not finish the upload within 10 minutes')
    await sleep(POLL_MS)
    state = (await status()).lastAsyncUploadState
  }
  if (state !== 'SUCCEEDED') throw new Error(`the Chrome Web Store upload ended as ${state || 'unknown'}`)
  if (up.crxVersion && up.crxVersion !== version) throw new Error(`the Chrome package is ${up.crxVersion}, the manifest says ${version}`)
  // An upload finished later reports no version; the zip is the release's, checked against its SHA256SUMS.
  if (!up.crxVersion) log('notice', `the Chrome Web Store finished the upload later and did not report its version; sending it as ${version}`)
  const pub = await request(fetchImpl, 'publishing', `${api}/v2/${name}:publish`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: '{}',
  })
  for (const w of pub.warningInfo?.warnings ?? []) log('warning', `Chrome Web Store: ${w.description || w.reason}`)
  log('notice', `${version} sent to the Chrome Web Store (${pub.state || 'submitted'})`)
  return { submitted: version, state: pub.state }
}

/** A workflow annotation; `%`, CR and LF escaped as @actions/core does, so a store's answer cannot start a workflow command. */
export function defaultLog(level, message) {
  console.log(`::${level}::${String(message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`)
}

/** Both stores for `tag`, each on its own; never throws. */
export async function run({ tag, dist, env, root = ROOT, log = defaultLog, ...opts }) {
  if (!finalVersion(tag)) {
    log('notice', `${tag} is not a final release: the extension is not sent to the stores`)
    return {}
  }
  const manifest = JSON.parse(readFileSync(join(root, 'extension/manifest.src.json'), 'utf8'))
  const version = manifest.version
  const out = {}
  const guard = async (store, fn) => {
    try {
      out[store] = await fn()
    } catch (err) {
      log('warning', `${store}: ${err.message}`)
      out[store] = { failed: err.message }
    }
  }
  await guard('addons.mozilla.org', () =>
    firefox({
      ...opts,
      log,
      version,
      zip: join(dist, 'opentodo-browser-extension-firefox.zip'),
      guid: manifest.browser_specific_settings.gecko.id,
      issuer: env.AMO_JWT_ISSUER,
      secret: env.AMO_JWT_SECRET,
      notes: extensionNotes(readFileSync(join(root, 'extension/CHANGELOG.md'), 'utf8'), version),
      approval: reviewerNotes(readFileSync(join(root, 'extension/store/privacy.md'), 'utf8'), tag),
    }),
  )
  await guard('Chrome Web Store', () =>
    chrome({
      ...opts,
      log,
      version,
      zip: join(dist, 'opentodo-browser-extension-chrome.zip'),
      credentials: env.CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON,
      publisher: env.CHROME_WEBSTORE_PUBLISHER_ID,
    }),
  )
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [tag, dist = 'dist'] = process.argv.slice(2)
  if (!tag) {
    console.error('usage: node scripts/release/extension-stores.mjs <tag> [dist]')
    process.exit(2)
  }
  const out = await run({ tag, dist, env: process.env }).catch((err) => {
    defaultLog('warning', `browser extension stores: ${err.message}`)
    return {}
  })
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = Object.entries(out).map(([store, r]) => `- ${store}: ${r.submitted ? `${r.submitted} sent` : r.skipped ? `not sent (${r.skipped})` : `failed (${r.failed})`}`)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Browser extension in the stores\n\n${lines.join('\n')}\n`)
  }
}
