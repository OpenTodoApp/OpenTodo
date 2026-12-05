// The built theme kit against the app (theme-library D8, task 4.3): the module the
// site bundle ships, built from the same source, derives and checks every built-in
// theme exactly as the app's derive.ts and check.ts do, and writes the same links.
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { checkTheme } from './check'
import { deriveTheme } from './derive'
import type { ThemeDocument } from './format'
import { encodeThemePayload } from './link'

type Kit = typeof import('./kit')
let kit: Kit
const builtinDir = join(__dirname, 'builtin')
const builtins = readdirSync(builtinDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(builtinDir, f), 'utf8')) as ThemeDocument)

beforeAll(async () => {
  // @ts-expect-error a plain ES module of the repository's scripts, without types
  const { buildThemeKit } = await import('../../../../scripts/theme-kit.mjs')
  const file: string = await buildThemeKit(mkdtempSync(join(tmpdir(), 'theme-kit-')))
  kit = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Kit
}, 120_000)

describe('the built theme kit', () => {
  it('covers every built-in theme', () => expect(builtins.length).toBeGreaterThanOrEqual(16))

  for (const doc of builtins) {
    it(`derives and checks ${doc.id} as the app does`, async () => {
      const resolved = kit.deriveTheme(doc)
      expect(resolved).toEqual(deriveTheme(doc))
      expect(kit.checkTheme(resolved)).toEqual(checkTheme(deriveTheme(doc)))
      expect(await kit.encodeThemePayload([doc])).toBe(await encodeThemePayload([doc]))
    })
  }
})
