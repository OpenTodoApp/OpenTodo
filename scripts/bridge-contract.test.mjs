// The bridge contract generator (bridge-contract tasks 1.2, 1.3): golden output for a sample
// schema covering every construct, the schema checks and the additive rule.
// UPDATE_GOLDEN=1 node --test scripts/bridge-contract.test.mjs rewrites the golden files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generate, loadSchemas, snapshot, additiveProblems } from './bridge-contract.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const data = path.join(here, 'testdata/bridge-contract')
const golden = path.join(data, 'golden')

test('the sample schema generates the golden TypeScript, Kotlin and Swift', () => {
  const { files } = generate(path.join(data, 'schema'))
  for (const [rel, text] of Object.entries(files)) {
    const g = path.join(golden, path.basename(rel))
    if (process.env.UPDATE_GOLDEN) { fs.mkdirSync(golden, { recursive: true }); fs.writeFileSync(g, text); continue }
    assert.equal(text, fs.readFileSync(g, 'utf8'), `${path.basename(rel)} differs from its golden file`)
  }
  if (!process.env.UPDATE_GOLDEN) assert.deepEqual(fs.readdirSync(golden).sort(), Object.keys(files).map((r) => path.basename(r)).sort())
})

test('the repository contract is up to date', () => {
  const { files } = generate(path.join(here, '..', 'mobile/contract/schema'))
  for (const [rel, text] of Object.entries(files)) {
    assert.equal(fs.readFileSync(path.join(here, '..', rel), 'utf8'), text, `${rel}: run make bridge-contract`)
  }
})

function schemaDir(defs, methods = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contract-'))
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify({ $defs: defs, 'x-methods': methods }))
  return dir
}
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false, 'x-since': 0 })

test('the schema checks refuse what the generator cannot mirror', () => {
  const cases = [
    [{ A: { ...obj({ a: { type: 'string' } }), format: 'date' } }, /unsupported keyword format/],
    [{ A: { type: 'string' } }, /x-since is required/],
    [{ A: obj({ a: { type: 'string', enum: ['x'] } }) }, /enum must be its own definition/],
    [{ A: { type: 'object', properties: { a: { type: 'string' } }, 'x-since': 0 } }, /additionalProperties: false/],
    [{ A: obj({ a: { type: 'array', items: { type: 'string' } } }) }, /needs maxItems/],
    [{ A: obj({ a: { $ref: '#/$defs/B' } }) }, /unknown \$ref/],
    [{ A: obj({ 'a-b': { type: 'string' } }) }, /lowerCamelCase/],
    [{ A: obj({ a: { type: 'string' } }, ['b']) }, /required b is not a property/],
    [{ A: obj({ a: { type: 'string' } }), B: { oneOf: [{ $ref: '#/$defs/A' }], 'x-since': 0 } }, /no const kind/],
    [{ A: { type: 'null', 'x-since': 0 } }, /type must be one of/],
  ]
  for (const [defs, err] of cases) assert.throws(() => loadSchemas(schemaDir(defs)), err)
  const channel = (c, defs = { A: obj({}) }) => {
    const dir = schemaDir(defs)
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ 'x-channel': c }))
    return () => loadSchemas(dir)
  }
  assert.throws(channel({ views: { a: { data: 'A' } } }), /since is required/)
  assert.throws(channel({ views: { a: { since: 0, data: 'B' } } }), /data must name an object definition/)
  assert.throws(channel({ events: { a: { since: 0 } } }), /from must be page or shell/)
  assert.throws(channel({ events: { Ready: { since: 0, from: 'page' } } }), /lowercase with dashes/)
  assert.throws(channel({ topics: {} }), /no group topics/)
  assert.throws(() => loadSchemas(schemaDir({ A: obj({ a: { type: 'object', 'x-payload': true, properties: {} } }) })), /x-payload is true on a bare/)
  const versioned = schemaDir({ A: { ...obj({}), 'x-since': 2 } })
  fs.writeFileSync(path.join(versioned, '..', 'VERSION'), '1\n')
  assert.throws(() => loadSchemas(versioned), /newer than the contract version 1/)
  fs.rmSync(path.join(versioned, '..', 'VERSION'))
  assert.throws(() => loadSchemas(schemaDir({ A: obj({}) }, { m: 'B' })), /unknown definition B/)
})

test('the additive rule allows additions and refuses breaks', () => {
  const base = { A: obj({ a: { type: 'string' }, b: { type: 'integer' } }, ['a']), E: { type: 'string', enum: ['x', 'y'], 'x-since': 0 } }
  const snap = (defs) => snapshot(loadSchemas(schemaDir(defs)))
  const released = snap(base)
  assert.deepEqual(additiveProblems(released, snap({ ...base, A: obj({ a: { type: 'string' }, b: { type: 'integer' }, c: { type: 'boolean' } }, ['a']), E: { ...base.E, enum: ['x', 'y', 'z'] }, N: obj({}) })), [])
  assert.deepEqual(additiveProblems(released, snap({ ...base, A: obj({ a: { type: 'string' } }, ['a']) })), ['A.b: removed or renamed'])
  assert.deepEqual(additiveProblems(released, snap({ ...base, A: obj({ a: { type: 'string' }, b: { type: 'number' } }, ['a']) })), ['A.b: type changed from integer to number'])
  assert.deepEqual(additiveProblems(released, snap({ ...base, A: obj({ a: { type: 'string' }, b: { type: 'integer' } }, ['a', 'b']) })), ['A.b: newly required'])
  assert.deepEqual(additiveProblems(released, snap({ ...base, E: { ...base.E, enum: ['x'] } })), ['E: value y removed'])
  assert.deepEqual(additiveProblems(released, snap({ E: base.E })), ['A: removed'])
  const withChannel = (events) => {
    const dir = schemaDir(base)
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ 'x-channel': { events } }))
    return snapshot(loadSchemas(dir))
  }
  const ready = { ready: { since: 0, from: 'page' } }
  assert.deepEqual(additiveProblems(withChannel(ready), withChannel({ ...ready, gone: { since: 0, from: 'page' } })), [])
  assert.deepEqual(additiveProblems(withChannel(ready), withChannel({})), ['events:ready: removed'])
  assert.deepEqual(additiveProblems(withChannel(ready), withChannel({ ready: { since: 0, from: 'shell' } })), ['events:ready: type changed from page, data none to shell, data none'])
})

test('the generated validator follows the schema', async () => {
  const { files } = generate(path.join(data, 'schema'))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contract-ts-'))
  const file = path.join(dir, 'bridgeSchema.ts')
  fs.writeFileSync(file, files['web/src/generated/bridgeSchema.ts'])
  const { validate } = await import(file)
  const tag = { id: 'ab$', count: 2, v: 1 }
  assert.equal(validate('Rows', [{ kind: 'text', text: 'hi' }, { kind: 'tag', tags: [tag], totals: { a: 1 } }]), null)
  assert.match(validate('Rows', [{ kind: 'image' }]), /Rows\[0\]: unknown kind "image"/)
  assert.equal(validate('Envelope', { name: 'tags', data: { anything: [1] } }), null)
  assert.match(validate('Envelope', { name: 'tags', data: [1] }), /Envelope.data: must be an object/)
  assert.match(validate('Tag', { ...tag, id: '' }), /Tag.id: shorter than 1/)
  assert.match(validate('Tag', { ...tag, id: 'AB' }), /does not match/)
  assert.match(validate('Tag', { ...tag, count: 1.5 }), /must be an integer/)
  assert.match(validate('Tag', { ...tag, v: 2 }), /must be 1/)
  assert.match(validate('Tag', { ...tag, colour: 'green' }), /not one of/)
  assert.match(validate('Tag', { ...tag, extra: 1 }), /Tag.extra: not in the contract/)
  assert.match(validate('Tag', { id: 'a', v: 1 }), /Tag.count: missing/)
  assert.match(validate('TagRow', { kind: 'tag', tags: [tag, tag, tag, tag] }), /more than 3 items/)
  assert.match(validate('TagRow', { kind: 'tag', tags: [], totals: { a: 'x' } }), /TagRow.totals.a: must be an integer/)
})
