// The parity list's check (native-kit task 5.1) over a fake OpenSpec tree.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { checkParity } from './native-parity.mjs'

const root = mkdtempSync(join(tmpdir(), 'parity-'))
after(() => rmSync(root, { recursive: true, force: true }))
const write = (path, text) => {
  mkdirSync(join(root, path, '..'), { recursive: true })
  writeFileSync(join(root, path), text)
}
write('specs/phone-ui/spec.md', '# phone-ui\n\n## Requirements\n\n### Requirement: A calm Today on a phone\nText.\n\n### Requirement: Swipe actions\nText.\n')
write('specs/app-shell/spec.md', '### Requirement: Phone tab bar\nText.\n')
write('changes/archive/2027-01-10-calmer/specs/phone-ui/spec.md', '## MODIFIED Requirements\n\n### Requirement: A calm Today on a phone\nNew text.\n\n## ADDED Requirements\n\n### Requirement: Swipe actions\n')
write('changes/archive/2026-11-01-older/specs/app-shell/spec.md', '## MODIFIED Requirements\n\n### Requirement: Phone tab bar\n')
write('changes/archive/not-dated/specs/app-shell/spec.md', '## MODIFIED Requirements\n\n### Requirement: Phone tab bar\n')

const surface = (over = {}) => ({ updated: '2026-12-01', mirrors: ['phone-ui#A calm Today on a phone', 'app-shell#Phone tab bar'], hosted: ['phone-ui#Swipe actions'], ...over })

test('an empty list and a current surface pass', () => {
  assert.deepEqual(checkParity({}, root), { errors: [], warnings: [] })
  assert.deepEqual(checkParity({ today: surface({ updated: '2027-02-01' }) }, root), { errors: [], warnings: [] })
})

test('a name that is no requirement fails', () => {
  const { errors } = checkParity({ today: surface({ mirrors: ['phone-ui#A calm today on a phone', 'nope#Phone tab bar'] }) }, root)
  assert.deepEqual(errors, [
    'today: mirrors "phone-ui#A calm today on a phone" is not a requirement in openspec/specs',
    'today: mirrors "nope#Phone tab bar" is not a requirement in openspec/specs',
  ])
})

test('a malformed entry fails', () => {
  assert.equal(checkParity([], root).errors.length, 1)
  const { errors } = checkParity({ today: { updated: 'yesterday', mirrors: 'phone-ui#Swipe actions' } }, root)
  assert.deepEqual(errors, ['today: "updated" is not a date (YYYY-MM-DD)', 'today: "mirrors" is not a list', 'today: "hosted" is not a list'])
})

test('a mirrored requirement modified after the surface warns, naming the surface and the change', () => {
  const { errors, warnings } = checkParity({ today: surface() }, root)
  assert.deepEqual(errors, [])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /^today: "phone-ui#A calm Today on a phone" was modified by 2027-01-10-calmer after the surface's update \(2026-12-01\)/)
})

test('an added requirement, a hosted one, an older change and an undated folder do not warn', () => {
  const { warnings } = checkParity({ today: surface({ updated: '2027-01-10', mirrors: ['app-shell#Phone tab bar'] }) }, root)
  assert.deepEqual(warnings, [])
})
