// The widgets' priority circles on Android and iPhone (OpenSpec change widget-rows-like-app,
// design D3) are the app's priority tokens p1 to p3, light and dark, copied as sRGB hex because
// neither shell reads CSS. This test fails when a token or a copy changes alone.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import css from '../../index.css?raw'
import { parseThemes } from './css'
import { resolveToken } from './resolve'

// Vitest runs in web/.
const mobile = (p: string) => readFileSync(path.resolve(process.cwd(), '../mobile', p), 'utf8')
const hex = (c: { r: number; g: number; b: number }) => [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase()

describe('the widgets\' priority colours (widget-rows-like-app D3)', () => {
  const { lightTokens, darkTokens } = parseThemes(css)
  const want = (tokens: Record<string, string>) => [1, 2, 3].map((p) => hex(resolveToken(tokens, `p${p}`)))

  it('Android\'s priority_1 to priority_3 are the tokens, day and night', () => {
    const android = (dir: string) => [1, 2, 3].map((p) => new RegExp(`<color name="priority_${p}">#FF([0-9A-F]{6})</color>`).exec(mobile(`android/app/src/main/res/${dir}/colors.xml`))?.[1])
    expect(android('values')).toEqual(want(lightTokens))
    expect(android('values-night')).toEqual(want(darkTokens))
  })

  it('the iPhone widget\'s PriorityColour is the tokens, light and dark', () => {
    const swift = mobile('ios/OpenTodoWidget/TodayWidget.swift')
    const ios = (name: string) => {
      const map = new RegExp(`static let ${name}: \\[Int: UInt32\\] = \\[([^\\]]+)\\]`).exec(swift)?.[1] ?? ''
      return [1, 2, 3].map((p) => new RegExp(`${p}: 0x([0-9A-F]{6})`).exec(map)?.[1])
    }
    expect(ios('light')).toEqual(want(lightTokens))
    expect(ios('dark')).toEqual(want(darkTokens))
  })

  it('the iPhone widget\'s overdue colour is the Android widgets\' overdue pair, readable as small text', () => {
    const swift = mobile('ios/OpenTodoWidget/TodayWidget.swift')
    const ios = (name: string) => new RegExp(`static let ${name}: UInt32 = 0x([0-9A-F]{6})`).exec(swift)?.[1]
    const android = (dir: string) => /<color name="overdue">#FF([0-9A-F]{6})<\/color>/.exec(mobile(`android/app/src/main/res/${dir}/colors.xml`))?.[1]
    expect(ios('overdueLight')).toBe(android('values'))
    expect(ios('overdueDark')).toBe(android('values-night'))
    expect(ios('overdueLight')).toBeTruthy()
  })
})
