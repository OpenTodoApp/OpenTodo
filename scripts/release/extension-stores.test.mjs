// node --test scripts/release/extension-stores.test.mjs  (make repo-check)
// The browser extension's store submission against fake AMO and Chrome Web Store APIs: the calls
// and their order, the JWTs, the skips (no secrets, a version the store has, a review pending)
// and that a refusal only warns.
import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { amoAuth, chrome, compareVersions, defaultLog, extensionNotes, firefox, highest, reviewerNotes, run } from './extension-stores.mjs'

const dir = mkdtempSync(join(tmpdir(), 'extension-stores-'))
const zip = join(dir, 'pkg.zip')
writeFileSync(zip, Buffer.from('PK fake'))
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const account = JSON.stringify({ client_email: 'cws@example.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth.test/token' })

/** A fake fetch answering from `routes` ([method, url regex, (req) => [status, body]]), recording calls. */
function fake(routes) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const method = init.method || 'GET'
    calls.push({ method, url, init })
    const r = routes.find(([m, re]) => m === method && re.test(url))
    if (!r) return new Response('{"detail":"not found"}', { status: 404 })
    const [status, body] = r[2]({ url, init, n: calls.filter((c) => c.url === url).length })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }
  return { fetchImpl, calls }
}
const logs = () => {
  const out = []
  return { out, log: (level, message) => out.push(`${level}: ${message}`) }
}
const noSleep = async () => {}

test('versions compare numerically', () => {
  assert.equal(compareVersions('0.10.0', '0.9.2'), 1)
  assert.equal(compareVersions('0.8.1', '0.8.1'), 0)
  assert.equal(compareVersions('0.8', '0.8.1'), -1)
  assert.equal(highest(['0.6.1', '', undefined, '0.8.0', '0.7.0']), '0.8.0')
  assert.equal(highest([]), '')
})

test('the notes are the version section of extension/CHANGELOG.md, as plain text', () => {
  const changelog = readFileSync(new URL('../../extension/CHANGELOG.md', import.meta.url), 'utf8')
  const version = JSON.parse(readFileSync(new URL('../../extension/manifest.src.json', import.meta.url), 'utf8')).version
  assert.ok(extensionNotes(changelog, version).startsWith('• '), 'the current version has notes')
  const text = '# X\n\n## 0.9.0 - 2027-01-01\n\n- **Bold** and [a link](https://x.test).\n\n## 0.8.1 - 2026-12-28\n\n- Older.\n'
  assert.equal(extensionNotes(text, '0.9.0'), '• Bold and a link.')
  assert.throws(() => extensionNotes(text, '0.9.1'), /no section for 0\.9\.1/)
  assert.match(reviewerNotes('# Privacy\n', 'v1.33.0'), /tree\/v1\.33\.0\/extension[\s\S]*# Privacy$/)
})

test('the AMO JWT is HS256 with a fresh jti and lives at most five minutes', () => {
  const now = Date.UTC(2027, 0, 1)
  // Signed independently (Python hmac) with the secret s3cret: iss user:1:2, jti fixed-jti, one minute.
  assert.equal(amoAuth('user:1:2', 's3cret', now, 'fixed-jti'), 'JWT eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJ1c2VyOjE6MiIsImp0aSI6ImZpeGVkLWp0aSIsImlhdCI6MTc5ODc2MTYwMCwiZXhwIjoxNzk4NzYxNjYwfQ.zfv-LnhiQ8c0tnLFZxYm-q_nASEKMkoT97rDptuO8cw')
  const jti = (a) => JSON.parse(Buffer.from(a.split('.')[1], 'base64url')).jti
  assert.notEqual(jti(amoAuth('user:1:2', 's3cret', now)), jti(amoAuth('user:1:2', 's3cret', now)))
})

const amoArgs = { version: '0.9.0', zip, guid: 'share-capture@opentodo', issuer: 'user:1:2', secret: 's', notes: '• New.', approval: 'Reviewer notes', sleep: noSleep }

test('Firefox: uploads to the listed channel, waits for validation and creates a desktop-only version', async () => {
  const { fetchImpl, calls } = fake([
    ['GET', /\/versions\/\?filter=all_without_unlisted/, () => [200, { results: [{ version: '0.8.1' }, { version: '0.6.1' }] }]],
    ['POST', /\/api\/v5\/addons\/upload\/$/, () => [201, { uuid: 'u-1', processed: false }]],
    ['GET', /\/api\/v5\/addons\/upload\/u-1\/$/, ({ n }) => [200, n < 2 ? { uuid: 'u-1', processed: false } : { uuid: 'u-1', processed: true, valid: true, version: '0.9.0' }]],
    ['POST', /\/addon\/share-capture%40opentodo\/versions\/$/, () => [201, { id: 42 }]],
  ])
  const { out, log } = logs()
  assert.deepEqual(await firefox({ ...amoArgs, fetchImpl, log }), { submitted: '0.9.0' })
  assert.deepEqual(calls.map((c) => c.method), ['GET', 'POST', 'GET', 'GET', 'POST'])
  for (const c of calls) assert.match(c.init.headers.authorization, /^JWT [\w-]+\.[\w-]+\.[\w-]+$/)
  const form = calls[1].init.body
  assert.equal(form.get('channel'), 'listed')
  assert.equal(form.get('upload').name, 'opentodo-capture-0.9.0.zip')
  const body = JSON.parse(calls[4].init.body)
  assert.deepEqual(body, { upload: 'u-1', compatibility: ['firefox'], release_notes: { 'en-US': '• New.' }, approval_notes: 'Reviewer notes' })
  assert.match(out.at(-1), /^notice: 0\.9\.0 sent to addons\.mozilla\.org/)
})

test('Firefox: a version the store has or reviews is not sent; no secrets only warn', async () => {
  const { fetchImpl, calls } = fake([['GET', /\/versions\//, () => [200, { results: [{ version: '0.9.0' }] }]]])
  const { out, log } = logs()
  assert.deepEqual(await firefox({ ...amoArgs, fetchImpl, log }), { skipped: 'store has 0.9.0' })
  assert.equal(calls.length, 1)
  assert.match(out[0], /^notice: .*already has 0\.9\.0/)
  const none = fake([])
  assert.deepEqual(await firefox({ ...amoArgs, secret: '', fetchImpl: none.fetchImpl, log }), { skipped: 'no credentials' })
  assert.equal(none.calls.length, 0)
})

test('Firefox: an invalid package is refused with its errors', async () => {
  const { fetchImpl } = fake([
    ['GET', /\/versions\//, () => [200, { results: [] }]],
    ['POST', /\/upload\/$/, () => [201, { uuid: 'u-2', processed: true, valid: false, validation: { messages: [{ type: 'error', message: 'Bad manifest' }, { type: 'warning', message: 'meh' }] } }]],
  ])
  await assert.rejects(firefox({ ...amoArgs, fetchImpl, log: () => {} }), /invalid: Bad manifest$/)
})

const tokenRoute = ['POST', /^https:\/\/oauth\.test\/token$/, ({ init }) => {
  const form = new URLSearchParams(init.body.toString())
  const [h, c, s] = form.get('assertion').split('.')
  const ok = createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s, 'base64url'))
  const claims = JSON.parse(Buffer.from(c, 'base64url'))
  return ok && claims.scope === 'https://www.googleapis.com/auth/chromewebstore' ? [200, { access_token: 'tok' }] : [401, {}]
}]
const cwsArgs = { version: '0.9.0', zip, credentials: account, publisher: 'pub-1', sleep: noSleep }
const item = '/publishers/pub-1/items/aohlkamgjanbbmkobfhhemdbliadlned'

test('Chrome: uploads, waits for the upload and publishes, with the Chrome Web Store scope only', async () => {
  const { fetchImpl, calls } = fake([
    tokenRoute,
    ['GET', /:fetchStatus$/, ({ n }) => [200, n === 1
      ? { publishedItemRevisionStatus: { state: 'PUBLISHED', distributionChannels: [{ crxVersion: '0.8.1', deployPercentage: 100 }] } }
      : { lastAsyncUploadState: 'SUCCEEDED' }]],
    ['POST', /\/upload\/v2\/.*:upload$/, () => [200, { uploadState: 'IN_PROGRESS' }]],
    ['POST', /\/v2\/.*:publish$/, () => [200, { state: 'PENDING_REVIEW' }]],
  ])
  const { out, log } = logs()
  assert.deepEqual(await chrome({ ...cwsArgs, fetchImpl, log }), { submitted: '0.9.0', state: 'PENDING_REVIEW' })
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url.replace(/^https:\/\/[^/]+/, '')}`), [
    'POST /token',
    `GET /v2${item}:fetchStatus`,
    `POST /upload/v2${item}:upload`,
    `GET /v2${item}:fetchStatus`,
    `POST /v2${item}:publish`,
  ])
  for (const c of calls.slice(1)) assert.equal(c.init.headers.authorization, 'Bearer tok')
  assert.match(out.at(-1), /^notice: 0\.9\.0 sent to the Chrome Web Store \(PENDING_REVIEW\)/)
})

test('Chrome: a review pending or a version the store has is not sent', async () => {
  const pending = fake([tokenRoute, ['GET', /:fetchStatus$/, () => [200, { submittedItemRevisionStatus: { state: 'PENDING_REVIEW', distributionChannels: [{ crxVersion: '0.8.1' }] } }]]])
  const { out, log } = logs()
  assert.deepEqual(await chrome({ ...cwsArgs, fetchImpl: pending.fetchImpl, log }), { skipped: 'review pending' })
  assert.match(out[0], /^warning: .*still reviewing 0\.8\.1/)
  assert.equal(pending.calls.length, 2)
  const has = fake([tokenRoute, ['GET', /:fetchStatus$/, () => [200, { submittedItemRevisionStatus: { state: 'STAGED', distributionChannels: [{ crxVersion: '0.9.0' }] } }]]])
  assert.deepEqual(await chrome({ ...cwsArgs, fetchImpl: has.fetchImpl, log }), { skipped: 'store has 0.9.0' })
  const rejected = fake([tokenRoute, ['GET', /:fetchStatus$/, () => [200, { submittedItemRevisionStatus: { state: 'REJECTED', distributionChannels: [{ crxVersion: '0.9.0' }] } }]], ['POST', /:upload$/, () => [200, { uploadState: 'FAILED' }]]])
  await assert.rejects(chrome({ ...cwsArgs, fetchImpl: rejected.fetchImpl, log }), /upload ended as FAILED/, 'a rejected version can be sent again')
})

test('run: a release candidate sends nothing, and a refusal or missing secrets only warn', async () => {
  const { out, log } = logs()
  assert.deepEqual(await run({ tag: 'v1.33.0-rc.1', dist: dir, env: {}, log }), {})
  for (const b of ['firefox', 'chrome']) writeFileSync(join(dir, `opentodo-browser-extension-${b}.zip`), 'PK')
  const { fetchImpl } = fake([['GET', /\/versions\//, () => [401, { detail: 'Invalid JWT' }]]])
  const res = await run({ tag: 'v1.33.0', dist: dir, env: { AMO_JWT_ISSUER: 'i', AMO_JWT_SECRET: 's' }, fetchImpl, log, sleep: noSleep })
  assert.match(res['addons.mozilla.org'].failed, /refused \(401\)/)
  assert.deepEqual(res['Chrome Web Store'], { skipped: 'no credentials' })
  assert.ok(out.some((l) => /^warning: addons\.mozilla\.org: reading the add-on versions refused \(401\)/.test(l)))
})

test('a pasted key that is not JSON never reaches the log, and annotations cannot start a workflow command', async () => {
  const bad = fake([])
  await assert.rejects(chrome({ ...cwsArgs, credentials: 'MIIEvQIBADANBg', fetchImpl: bad.fetchImpl, log: () => {} }), (err) => err.message === 'CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON is not valid JSON')
  const printed = []
  const orig = console.log
  console.log = (s) => printed.push(s)
  try {
    defaultLog('warning', 'refused: 100%\n::add-mask::x\r')
  } finally {
    console.log = orig
  }
  assert.deepEqual(printed, ['::warning::refused: 100%25%0A::add-mask::x%0D'])
})
