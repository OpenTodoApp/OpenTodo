// Simplified Chinese quick add (GitHub issue #3288, OpenSpec change quick-add-chinese).
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { loadChinese, segmenterFor } from './segment'
import { activeLanguages, BUNDLED_LANGUAGES, vocabulariesFor } from './vocab'
import { zhNumber } from './zh'

// Friday 9 October 2026, 10:00.
const TODAY = '2026-10-09'
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({ today: TODAY, now: '10:00', languages: ['zh-CN'], projects: [{ id: 'p-shop', name: '购物' }], dayParts: true, ...over })
const read = (line: string, over: Partial<ParseContext> = {}) => {
  const r = parse(line, ctx(over))
  return { title: r.title, due: r.due, recurrence: r.recurrence, deadline: r.deadline, start: r.start, evening: r.evening, dayPart: r.dayPart, priority: r.priority, projectId: r.projectId, reminders: r.reminders }
}

// Module state is reset before each test; the import itself stays cached.
beforeEach(() => loadChinese())

describe('Chinese quick add', () => {
  it('is a quick-add language without a vocabulary of its own, and its segmenter loads on demand', () => {
    expect(BUNDLED_LANGUAGES).toContain('zh')
    expect(activeLanguages(['zh-CN', 'en-US'])).toEqual(['zh', 'en'])
    expect(vocabulariesFor(['zh-CN']).map((v) => v.code)).toEqual(['en'])
    expect(segmenterFor(['en'])).toBeNull()
    expect(segmenterFor(['zh'])).not.toBeNull()
  })

  it('reads Chinese numerals', () => {
    expect([zhNumber('三'), zhNumber('十'), zhNumber('十五'), zhNumber('二十'), zhNumber('二十五'), zhNumber('两'), zhNumber('15')]).toEqual([3, 10, 15, 20, 25, 2, 15])
  })

  it('reads days, dates and times written without spaces', () => {
    expect(read('明天买牛奶')).toMatchObject({ title: '买牛奶', due: { date: '2026-10-10' } })
    expect(read('买牛奶明天')).toMatchObject({ title: '买牛奶', due: { date: '2026-10-10' } })
    expect(read('后天交报告')).toMatchObject({ title: '交报告', due: { date: '2026-10-11' } })
    expect(read('大后天去银行')).toMatchObject({ title: '去银行', due: { date: '2026-10-12' } })
    expect(read('明天下午3点开会')).toMatchObject({ title: '开会', due: { date: '2026-10-10', time: '15:00' } })
    expect(read('周五上午9点半看牙医')).toMatchObject({ title: '看牙医', due: { date: '2026-10-16', time: '09:30' } })
    expect(read('晚上8点15分给妈妈打电话')).toMatchObject({ title: '给妈妈打电话', due: { date: '2026-10-09', time: '20:15' } })
    expect(read('三点钟见客户')).toMatchObject({ title: '见客户', due: { date: TODAY, time: '15:00' } })
    expect(read('买明天牛奶')).toMatchObject({ title: '买牛奶', due: { date: '2026-10-10' } })
    expect(read('3月5日交房租')).toMatchObject({ title: '交房租', due: { date: '2027-03-05' } })
    expect(read('2027年1月2日续签护照')).toMatchObject({ title: '续签护照', due: { date: '2027-01-02' } })
    expect(read('十月二十号体检')).toMatchObject({ title: '体检', due: { date: '2026-10-20' } })
    expect(read('３天后取快递')).toMatchObject({ title: '取快递', due: { date: '2026-10-12' } })
    expect(read('2小时后回复邮件')).toMatchObject({ title: '回复邮件', due: { date: '2026-10-09', time: '12:00' } })
  })

  it('reads next week and this week in calendar weeks that start on Monday', () => {
    // Friday the 9th: 下周五 is the 16th, 下周一 the 12th, 这周六 the 10th; 这周一 has passed and stays text.
    expect(read('下周五提交')).toMatchObject({ title: '提交', due: { date: '2026-10-16' } })
    expect(read('下周一提交')).toMatchObject({ title: '提交', due: { date: '2026-10-12' } })
    expect(read('这周六爬山')).toMatchObject({ title: '爬山', due: { date: '2026-10-10' } })
    expect(read('这周一的会')).toMatchObject({ title: '这周一的会', due: null })
    expect(read('上周一的会')).toMatchObject({ title: '上周一的会', due: null })
    expect(read('下周整理文件')).toMatchObject({ title: '整理文件', due: { date: '2026-10-12' } })
  })

  it('reads repeats', () => {
    expect(read('每天喝水')).toMatchObject({ title: '喝水', recurrence: 'every day' })
    expect(read('每周一三五跑步')).toMatchObject({ title: '跑步', recurrence: 'every monday, wednesday, friday' })
    expect(read('每个工作日早上9点站会')).toMatchObject({ title: '站会', recurrence: 'every weekday', due: { time: '09:00' } })
    expect(read('每两周打扫车库')).toMatchObject({ title: '打扫车库', recurrence: 'every 2 weeks' })
    expect(read('每月15号付信用卡')).toMatchObject({ title: '付信用卡', recurrence: 'every 15th' })
    expect(read('每年续保险')).toMatchObject({ title: '续保险', recurrence: 'every year' })
  })

  it('reads deadlines, evenings, someday and the attribute tokens', () => {
    expect(read('周五前交方案')).toMatchObject({ title: '交方案', deadline: '2026-10-16', due: null })
    expect(read('截止下周五写完报告')).toMatchObject({ title: '写完报告', deadline: '2026-10-16' })
    expect(read('今晚洗衣服')).toMatchObject({ title: '洗衣服', evening: true, due: { date: TODAY } })
    expect(read('明天下午取包裹')).toMatchObject({ title: '取包裹', dayPart: 'afternoon', due: { date: '2026-10-10' } })
    expect(read('有空的时候学吉他')).toMatchObject({ title: '学吉他', start: 'someday' })
    expect(read('买牛奶 明天 p1 #购物')).toMatchObject({ title: '买牛奶', priority: 1, projectId: 'p-shop', due: { date: '2026-10-10' } })
    expect(read('买牛奶p1')).toMatchObject({ title: '买牛奶', priority: 1 })
  })

  it('reads reminders', () => {
    expect(read('明天下午3点开会提前1小时提醒')).toMatchObject({ title: '开会', due: { date: '2026-10-10', time: '15:00' }, reminders: [{ kind: 'offset', minutes: -60 }] })
    expect(read('开会提前一小时提醒我')).toMatchObject({ title: '开会', reminders: [{ kind: 'offset', minutes: -60 }] })
    expect(read('交报告1天前提醒')).toMatchObject({ title: '交报告', reminders: [{ kind: 'offset', minutes: -1440 }] })
    expect(read('吃药提前15分钟提醒')).toMatchObject({ title: '吃药', reminders: [{ kind: 'offset', minutes: -15 }] })
    expect(read('吃药提前半小时提醒')).toMatchObject({ title: '吃药', reminders: [{ kind: 'offset', minutes: -30 }] })
    expect(read('明天9点开会准时提醒')).toMatchObject({ title: '开会', reminders: [{ kind: 'offset', minutes: 0 }] })
    expect(read('买牛奶明天9点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', date: '2026-10-10', time: '09:00' }] })
    expect(read('买牛奶提醒我明天9点')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', date: '2026-10-10', time: '09:00' }] })
    expect(read('买牛奶中午1点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', time: '13:00' }] })
    expect(read('买牛奶早晨6点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', time: '06:00' }] })
    expect(read('买牛奶凌晨1点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', time: '01:00' }] })
    expect(read('买牛奶傍晚6点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', time: '18:00' }] })
    expect(read('开会提前一刻钟提醒')).toMatchObject({ title: '开会', reminders: [{ kind: 'offset', minutes: -15 }] })
    expect(read('开会提前三十分钟提醒')).toMatchObject({ title: '开会', reminders: [{ kind: 'offset', minutes: -30 }] })
    expect(read('开会到点提醒')).toMatchObject({ title: '开会', reminders: [{ kind: 'offset', minutes: 0 }] })
    // Midnight is never noon; noon stays noon.
    expect(read('买牛奶晚上12点提醒我')).toMatchObject({ title: '买牛奶', reminders: [{ kind: 'moment', time: '00:00' }] })
    expect(read('晚上12点睡觉')).toMatchObject({ title: '睡觉', due: { date: '2026-10-10', time: '00:00' } })
    expect(read('凌晨12点睡觉')).toMatchObject({ title: '睡觉', due: { date: '2026-10-10', time: '00:00' } })
    expect(read('中午12点吃饭')).toMatchObject({ title: '吃饭', due: { date: TODAY, time: '12:00' } })
    // A reminder word inside an ordinary title eats nothing: the date and time are the due.
    expect(read('提醒自己带伞明天下午3点')).toMatchObject({ title: '提醒自己带伞', due: { date: '2026-10-10', time: '15:00' }, reminders: [] })
    expect(read('提醒我带伞明天下午3点')).toMatchObject({ title: '提醒我带伞', due: { date: '2026-10-10', time: '15:00' }, reminders: [] })
    // No due yet: an offset stays relative (it fires once a due is set), a moment stands alone.
    expect(read('开会提前1小时提醒')).toMatchObject({ title: '开会', due: null, reminders: [{ kind: 'offset', minutes: -60 }] })
    expect(read('买牛奶9点提醒我')).toMatchObject({ title: '买牛奶', due: null, reminders: [{ kind: 'moment', date: null, time: '09:00' }] })
  })

  it('leaves ordinary words alone', () => {
    expect(read('早一点出门')).toMatchObject({ title: '早一点出门', due: null })
    expect(read('需要3小时')).toMatchObject({ title: '需要3小时', due: null })
    expect(read('"明天"这个词')).toMatchObject({ title: '明天这个词', due: null })
    // Without Chinese among the languages nothing is split.
    expect(read('明天买牛奶', { languages: ['en'] })).toMatchObject({ title: '明天买牛奶', due: null })
  })
})
