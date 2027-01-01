// The words of People (OpenSpec change people, design D3): the groups and
// how much is open.
import { t } from '../../lib/i18n'
import { formatDate, formatDateParts } from '../../lib/dates'
import type { RingId } from '../../lib/orbit'
import type { CircleRule } from '../../lib/smartCircles'
import type { PersonRole } from '../../lib/persons'
import { readDay, type NextDate } from '../../lib/touch'
import type { Circle, PersonDate, PersonWay } from '../../lib/types'

export const ROLE_LABEL: Record<PersonRole, () => string> = {
  waiting: () => t('Waiting on'),
  talk: () => t('To talk about'),
  about: () => t('To do'),
  lent: () => t('Lent'),
  borrowed: () => t('Borrowed'),
}

export const WAY_LABEL: Record<PersonWay['kind'], () => string> = { phone: () => t('Phone'), email: () => t('Email'), address: () => t('Address'), link: () => t('Link') }

/** How the user was in touch; empty for a word the app does not know. */
export function howWords(how: string): string {
  switch (how) {
    case 'met': return t('In person')
    case 'call': return t('Phone call')
    case 'message': return t('Message')
  }
  return ''
}

/** What fits under a small face. */
export const firstName = (p: { name: string }): string => p.name.trim().split(/\s+/)[0]

export const openTasksWords = (n: number): string => t('{n, plural, one {# open task} other {# open tasks}}', { n })

/** The rhythms a circle can have, in days; 0 is none. */
export const RHYTHMS: readonly number[] = [0, 7, 14, 30, 90, 180, 365]

/** Those, with one more a rhythm may already have. */
export const rhythmsWith = (days: number): readonly number[] => (RHYTHMS.includes(days) ? RHYTHMS : [...RHYTHMS, days].sort((a, b) => a - b))

/** "Every month"; any other number of days, as the terminal may set, in days. */
export function everyWords(days: number): string {
  switch (days) {
    case 0: return t('No rhythm')
    case 7: return t('Every week')
    case 14: return t('Every 2 weeks')
    case 30: return t('Every month')
    case 90: return t('Every 3 months')
    case 180: return t('Every 6 months')
    case 365: return t('Every year')
  }
  return t('Every {n, plural, one {# day} other {# days}}', { n: days })
}

/** How long, in whole months or years where it is: "3 months", "10 days". */
export function longWords(days: number): string {
  if (days % 365 === 0) return t('{n, plural, one {# year} other {# years}}', { n: days / 365 })
  if (days % 30 === 0) return t('{n, plural, one {# month} other {# months}}', { n: days / 30 })
  return t('{n, plural, one {# day} other {# days}}', { n: days })
}

/** The conditions of a circle in a line: "Berlin · Not in touch: 3 months". */
export const ruleWords = (rule: CircleRule | null, circles: readonly Circle[]): string => (!rule ? '' : [
  rule.circle && circles.find((c) => c.id === rule.circle)?.name,
  rule.place,
  rule.quiet && t('Not in touch: {time}', { time: longWords(rule.quiet) }),
  rule.open && (rule.open === 'any' ? t('Something open') : ROLE_LABEL[rule.open]()),
  rule.birthday !== undefined && t('Birthday'),
].filter(Boolean).join(' · '))

/** How long before a day its reminder comes. */
export function beforeWords(days: number): string {
  switch (days) {
    case 0: return t('On the day')
    case 1: return t('1 day before')
    case 7: return t('1 week before')
    case 14: return t('2 weeks before')
  }
  return t('{n, plural, one {# day before} other {# days before}}', { n: days })
}

export const RING_LABEL: Record<RingId, () => string> = {
  weeks: () => t('Every week or two'),
  month: () => t('Every month'),
  months: () => t('Every few months'),
  year: () => t('Now and then'),
}

/** What somebody is to `name`: the words the app knows, or the user's own. */
export function tieWords(kind: string, name: string): string {
  switch (kind) {
    case 'partner': return t('Partner')
    case 'spouse': return t('Spouse')
    case 'ex': return t('Former partner')
    case 'parent': return t('Parent')
    case 'child': return t('Child')
    case 'sibling': return t('Sibling')
    case 'grandparent': return t('Grandparent')
    case 'grandchild': return t('Grandchild')
    case 'stepparent': return t('Stepparent')
    case 'stepchild': return t('Stepchild')
    case 'godparent': return t('Godparent')
    case 'godchild': return t('Godchild')
    case 'auntuncle': return t('Aunt or uncle')
    case 'niecenephew': return t('Niece or nephew')
    case 'cousin': return t('Cousin')
    case 'relative': return t('Relative')
    case 'friend': return t('Friend')
    case 'neighbour': return t('Neighbour')
    case 'housemate': return t('Housemate')
    case 'colleague': return t('Colleague')
    case 'manager': return t('Manager')
    case 'report': return t('Reports to {name}', { name })
    case 'mentor': return t('Mentor')
    case 'mentee': return t('Mentee')
    case 'introducer': return t('Introduced {name}', { name })
    case 'introduced': return t('Met through {name}', { name })
  }
  return kind
}

export const dateLabel = (d: PersonDate): string => (d.kind === 'birthday' ? t('Birthday') : d.label)

/** "Died 3 May 2021", "Died 2021", or only "Died" when the day is not known; empty while they live. */
export const diedWords = (on: string | undefined): string => (!on ? '' : on === 'yes' ? t('Died') : t('Died {day}', { day: dayWords(on) }))

/** What a day makes when it comes: "turns 41" for a birthday, "3 years" for another one; empty without a year. */
export const yearsWords = (d: NextDate): string =>
  d.years < 1 ? '' : d.kind === 'birthday' ? t('turns {n}', { n: d.years }) : t('{n, plural, one {# year} other {# years}}', { n: d.years })

/** The day as it was saved: "5 January 1986", "12 September". */
export function dayWords(date: string): string {
  const at = readDay(date)
  if (!at) return date
  return at.year === null ? formatDate(`2000${date.slice(1)}`, 'dayMonth') : formatDateParts(date, { day: 'numeric', month: 'long', year: 'numeric' })
}
