import { describe, expect, it } from 'vitest'
import { customAccentStyle } from '../lib/appearance'
import { accentAttrs } from './FormLook'

// desk-form-look D3: the public page sets the custom accent's properties itself, without
// loading the app's appearance code; they must stay the ones the app writes.
describe('a form\'s colour', () => {
  it('uses the custom accent\'s properties', () => {
    const v = { light: '#c2410c', dark: '#f0a070', on: '#ffffff' }
    expect(accentAttrs({ input: '#c2410c', ...v }).style).toEqual(customAccentStyle(v))
    expect(accentAttrs({ input: '#c2410c', ...v, button: '#123456' }).style).toEqual(customAccentStyle({ ...v, button: '#123456' }))
    expect(accentAttrs(null)).toEqual({})
  })
})
