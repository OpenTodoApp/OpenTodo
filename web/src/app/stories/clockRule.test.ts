// The story clock rule (eslint.config.js, design-workbench-hardening D7): a story that measures
// elapsed time with Date.now() or new Date() fails lint; performance.now() passes. The samples
// are linted in memory, so nothing here reaches the build or the lint of src.
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: process.cwd() })

async function lint(code: string) {
  const [result] = await eslint.lintText(code, { filePath: 'src/app/stories/sample.stories.ts' })
  return result.messages.map((m) => m.ruleId)
}

describe('clock rule in story files', () => {
  it('reports a Date.now() difference', async () => {
    expect(await lint('export const elapsed = (start: number) => Date.now() - start\n')).toEqual(['no-restricted-syntax'])
  })

  it('reports a new Date() difference', async () => {
    expect(await lint('export const elapsed = (start: number) => new Date() - start\n')).toEqual(['no-restricted-syntax'])
  })

  it('allows performance.now() for elapsed time', async () => {
    expect(await lint('export const elapsed = (start: number) => performance.now() - start\n')).toEqual([])
  })

  it('allows an offset from the frozen now', async () => {
    expect(await lint('const MIN = 60_000\nexport const a = Date.now() - 10 * MIN\nexport const b = Date.now() - 3600_000\nexport const c = Date.now() - MIN\n')).toEqual([])
  })

  it('reports a difference from a member or a variable', async () => {
    expect(await lint('export const a = (s: { at: number }) => Date.now() - s.at\n')).toEqual(['no-restricted-syntax'])
  })

  it('allows reading Date.now() without subtracting it', async () => {
    expect(await lint('export const stamp = () => Date.now()\n')).toEqual([])
  })
})
