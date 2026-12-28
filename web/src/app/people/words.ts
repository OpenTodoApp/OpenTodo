// The words of People (OpenSpec change people, design D3): the three groups and
// how much is open.
import { t } from '../../lib/i18n'
import type { MomentKind } from '../../lib/moments'
import type { PersonRole } from '../../lib/persons'

export const ROLE_LABEL: Record<PersonRole, () => string> = {
  waiting: () => t('Waiting on'),
  talk: () => t('To talk about'),
  about: () => t('To do'),
}

export const openTasksWords = (n: number): string => t('{n, plural, one {# open task} other {# open tasks}}', { n })

/** The kinds of moment (people-diary D1). */
export const KIND_LABEL: Record<MomentKind, () => string> = {
  together: () => t('Together'),
  call: () => t('Phone call'),
  message: () => t('Message'),
}
