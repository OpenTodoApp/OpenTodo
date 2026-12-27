// The words of People (OpenSpec change people, design D3): the three groups and a
// person's one line in the list of everybody.
import { t } from '../../lib/i18n'
import { openCount, type OpenWith, type PersonRole } from '../../lib/persons'

export const ROLE_LABEL: Record<PersonRole, () => string> = {
  waiting: () => t('Waiting on'),
  talk: () => t('To talk about'),
  about: () => t('To do'),
}

export const openTasksWords = (n: number): string => t('{n, plural, one {# open task} other {# open tasks}}', { n })

/** What is open with a person: how much is waited on, else how much is open; '' for nothing. */
export function openWords(open: OpenWith | undefined): string {
  if (open?.waiting.length) return t('Waiting on {n}', { n: open.waiting.length })
  const n = openCount(open)
  return n ? openTasksWords(n) : ''
}
