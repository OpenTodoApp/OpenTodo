// The knip wrapper (scripts/knip.mjs): every finding of a knip 6 JSON report, one line each.
import { describe, expect, it } from 'vitest'
import { findings } from './knip.mjs'

// The knip 6 reporter: no root `files`, one row per file with every issue type as an array.
const row = (file, issues) => ({
  file, binaries: [], dependencies: [], devDependencies: [], duplicates: [], enumMembers: [], exports: [], files: [],
  namespaceMembers: [], optionalPeerDependencies: [], types: [], unlisted: [], unresolved: [], ...issues,
})
const report = {
  issues: [
    row('src/app/Dead.tsx', { files: [{ name: 'src/app/Dead.tsx' }] }),
    row('package.json', { owners: [{ name: '@web' }], dependencies: [{ name: 'left-pad', line: 3, col: 6, pos: 40 }] }),
    row('scripts/x.mjs', { binaries: [{ name: 'knip' }] }),
    row('src/a.ts', {
      exports: [{ name: 'one', line: 1 }, { name: 'two', line: 2 }],
      types: [{ name: 'Three', line: 3 }],
      duplicates: [[{ name: 'A' }, { name: 'default' }]],
      enumMembers: [{ namespace: 'Kind', name: 'Old', line: 4 }],
    }),
  ],
}

describe('knip wrapper', () => {
  it('lists every finding of a knip 6 report', () => {
    expect(findings(report)).toEqual([
      'files: src/app/Dead.tsx',
      'dependencies: package.json: left-pad',
      'binaries: scripts/x.mjs: knip',
      'duplicates: src/a.ts: A = default',
      'enumMembers: src/a.ts: Kind.Old',
      'exports: src/a.ts: one',
      'exports: src/a.ts: two',
      'types: src/a.ts: Three',
    ])
  })

  it('finds nothing in a clean report', () => {
    expect(findings({ issues: [] })).toEqual([])
    expect(findings({ issues: [row('src/b.ts', {})] })).toEqual([])
  })
})
