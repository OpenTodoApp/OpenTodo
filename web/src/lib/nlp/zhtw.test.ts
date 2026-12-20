// Traditional Chinese input through the Simplified segmenter (traditional-chinese):
// zh-TW is the first language code with a region, and activeLanguages reduces it
// to its primary subtag, so a Traditional Chinese interface reads quick add through
// the Simplified Chinese segmenter (#3288). Nothing is ever shown in the wrong
// script — the chips and the title keep the user's own spans — so the question is
// only what the segmenter reads. These tests pin the answer: phrases whose
// characters coincide in both scripts parse as they mean, and everything else
// stays untouched in the title. A rule that one day covers 週, 後 or 號 turns the
// no-op cases here into parses; update them then.
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { loadChinese } from './segment'
import { activeLanguages } from './vocab'

// Friday 9 October 2026, 10:00.
const TODAY = '2026-10-09'
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({ today: TODAY, now: '10:00', languages: ['zh-TW'], projects: [], dayParts: true, ...over })
const read = (line: string, over: Partial<ParseContext> = {}) => {
  const r = parse(line, ctx(over))
  return { title: r.title, due: r.due, recurrence: r.recurrence }
}

beforeEach(() => loadChinese())

describe('Traditional Chinese quick add', () => {
  it('activates the segmenter for a Traditional Chinese tag', () => {
    expect(activeLanguages(['zh-TW', 'en-US'])).toEqual(['zh', 'en'])
    expect(activeLanguages(['zh-HK'])).toEqual(['zh', 'en'])
  })

  it('reads the phrases written identically in both scripts', () => {
    expect(read('明天開會')).toMatchObject({ title: '開會', due: { date: '2026-10-10' } })
    expect(read('今天買菜')).toMatchObject({ title: '買菜', due: { date: TODAY } })
  })

  it('reads the Traditional forms the time rule already covers', () => {
    expect(read('明天下午三點開會')).toMatchObject({ title: '開會', due: { date: '2026-10-10', time: '15:00' } })
  })

  it('leaves the Traditional forms it does not cover untouched in the title', () => {
    expect(read('每週一買菜')).toMatchObject({ title: '每週一買菜', due: null })
    expect(read('下週五交報告')).toMatchObject({ title: '下週五交報告', due: null })
    expect(read('12月5號繳費')).toMatchObject({ title: '12月5號繳費', due: null })
    expect(read('後天繳費')).toMatchObject({ title: '後天繳費', due: null })
  })
})
