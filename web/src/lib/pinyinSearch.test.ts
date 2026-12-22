import { describe, expect, it } from 'vitest'
import { pinyinKeywords } from './pinyinSearch'

describe('pinyinKeywords', () => {
  it('produces full pinyin and initials for Chinese names', () => {
    const k = pinyinKeywords('叶协庆')
    expect(k).toContain('yexieqing')
    expect(k).toContain('yxq')
  })
  it('keeps Latin text searchable', () => {
    expect(pinyinKeywords('Alice').toLowerCase()).toContain('alice')
  })
})
