// The native kit's tokens (native-kit task 1.1): the values Tokens.kt and Tokens.swift carry
// are the stylesheet's, and the generated files are current.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { NATIVE_OUT, nativeRoleNames, nativeTokens, oklchHex, roleName, tokensKotlin, tokensSwift } from './tokens.mjs'

const ROOT = join(import.meta.dirname, '..')
const css = readFileSync(join(ROOT, 'web/src/index.css'), 'utf8')
const reference = JSON.parse(readFileSync(join(ROOT, 'web/src/lib/theme/reference.json'), 'utf8'))
const t = nativeTokens(css, reference)

test('the static tokens are the stylesheet values', () => {
  assert.deepEqual(t.space, { 'page-gutter': 16, 'page-top': 8, 'page-row': 40, 'page-gap': 12, 'page-section': 24 })
  assert.deepEqual(t.radius, { chip: 6, control: 7, card: 8, surface: 10, popover: 12, 'phone-card': 16 })
  assert.deepEqual(t.size, { row: 36, 'row-touch': 44, 'phone-row': 48, 'phone-row-compact': 44, 'hit-target': 44 })
  assert.deepEqual(t.duration, { ui: 120, emphasis: 250, moment: 400 })
  assert.deepEqual(t.ease, { calm: [0.2, 0.8, 0.2, 1], spring: [0.22, 1, 0.36, 1] })
  assert.deepEqual(t.type.body, { size: 13, lineHeight: 20, weight: 400, tracking: 0 })
  assert.deepEqual(t.type.hint, { size: 11.5, lineHeight: 16, weight: 500, tracking: 0 })
  assert.deepEqual(t.type.display, { size: 28, lineHeight: 34, weight: 650, tracking: -0.025 })
})

test('a token changed in the stylesheet changes the native one', () => {
  const edited = css.replace('--duration-ui: 120ms;', '--duration-ui: 140ms;').replace('--spacing-page-gutter: 1rem;', '--spacing-page-gutter: 1.25rem;')
  const e = nativeTokens(edited, reference)
  assert.equal(e.duration.ui, 140)
  assert.equal(e.space['page-gutter'], 20)
  assert.match(tokensKotlin(e), /const val UI = 140\n/)
  assert.match(tokensSwift(e), /static let pageGutter: Double = 20\n/)
})

test('a missing token fails instead of writing a guess', () => {
  assert.throws(() => nativeTokens(css.replace('--duration-moment: 400ms;', ''), reference), /--duration-moment/)
})

test('the fallback roles are OpenTodo Light and Dark in sRGB', () => {
  assert.equal(oklchHex([1, 0, 0, 1]), '#ffffff')
  assert.equal(oklchHex([0, 0, 0, 0.5]), '#00000080')
  // Emerald, the default accent, as the web app draws it.
  assert.equal(t.light.accent, '#047857')
  assert.equal(t.light.surface, '#ffffff')
  const roles = nativeRoleNames(reference)
  assert.ok(roles.includes('p1') && roles.includes('hue-slate-text') && !roles.includes('chart-base'))
  assert.deepEqual(Object.keys(t.dark), roles.map(roleName))
  for (const side of [t.light, t.dark]) for (const [k, v] of Object.entries(side)) assert.match(v, /^#[0-9a-f]{6}([0-9a-f]{2})?$/, k)
  // A translucent role keeps its alpha: the scrim.
  assert.equal(t.light.scrim.length, 9)
})

test('both files carry every role, as ARGB on Android and RGBA on iOS', () => {
  const kt = tokensKotlin(t)
  const sw = tokensSwift(t)
  assert.match(kt, /"accent" to 0xFF047857L,/)
  assert.match(sw, /"accent": 0x047857FF,/)
  assert.match(kt, /"scrim" to 0x59[0-9A-F]{6}L,/)
  for (const k of Object.keys(t.light)) {
    assert.ok(kt.includes(`"${k}" to `), k)
    assert.ok(sw.includes(`"${k}": `), k)
  }
})

test('the committed files are current', () => {
  assert.equal(readFileSync(join(ROOT, NATIVE_OUT.kotlin), 'utf8'), tokensKotlin(t), `${NATIVE_OUT.kotlin}: run make tokens-native`)
  assert.equal(readFileSync(join(ROOT, NATIVE_OUT.swift), 'utf8'), tokensSwift(t), `${NATIVE_OUT.swift}: run make tokens-native`)
})

test("the fallback roles are the web app's OpenTodo theme event (mobile/contract/fixtures/theme-default.json)", () => {
  const fixture = JSON.parse(readFileSync(join(ROOT, 'mobile/contract/fixtures/theme-default.json'), 'utf8'))
  const sent = JSON.parse(fixture.data)
  assert.deepEqual(t.light, sent.light)
  assert.deepEqual(t.dark, sent.dark)
})

test("the apps bundle the web app's Inter with its licence (scripts/fonts-native.sh)", () => {
  const read = (p) => readFileSync(join(ROOT, p))
  const android = read('mobile/android/app/src/main/res/font/inter.ttf')
  const ios = read('mobile/ios/OpenTodo/Kit/Fonts/Inter.ttf')
  assert.ok(android.equals(ios), 'the two apps carry different Inter files: run scripts/fonts-native.sh')
  // A TrueType font with the variable weight axis.
  assert.equal(android.readUInt32BE(0), 0x00010000)
  assert.ok(android.includes(Buffer.from('fvar')) && android.includes(Buffer.from('wght')))
  const ofl = read('web/src/assets/fonts/OFL.txt')
  assert.ok(read('mobile/android/app/src/main/assets/licenses/Inter-OFL.txt').equals(ofl))
  assert.ok(read('mobile/ios/OpenTodo/Kit/Fonts/Inter-OFL.txt').equals(ofl))
  assert.match(read('mobile/ios/OpenTodo/Info.plist').toString(), /<key>UIAppFonts<\/key>\s*<array>\s*<string>Inter\.ttf<\/string>/)
})
