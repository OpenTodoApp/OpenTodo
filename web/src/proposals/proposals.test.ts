import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// OpenSpec design-system "Design proposals before code": a proposal is checked for
// accessibility but never gets a visual baseline, and lives under Proposals/ in the workbench.
const dir = path.resolve(process.cwd(), 'src/proposals')
const files = readdirSync(dir).filter((f) => f.endsWith('.stories.tsx'))

describe('design proposals', () => {
  it('has the template', () => {
    expect(files).toContain('example.stories.tsx')
  })
  it.each(files)('%s is a no-visual story under Proposals/', (file) => {
    const meta = /const meta[^=]*=\s*\{([^}]*)\}/.exec(readFileSync(path.join(dir, file), 'utf8'))?.[1] ?? ''
    expect(meta, 'meta title').toMatch(/title:\s*'Proposals\//)
    expect(meta, "meta tags: ['no-visual']").toMatch(/tags:\s*\[[^\]]*'no-visual'/)
  })
})
