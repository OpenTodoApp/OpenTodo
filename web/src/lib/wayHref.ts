// Where a way to reach a person goes when tapped: a call, an email or a page; null for an address.
import { safeHref } from './markdown'
import type { PersonWay } from './types'

export function wayHref(w: PersonWay): string | null {
  if (w.kind === 'phone') return `tel:${w.value.replace(/[^\d+*#,;]/g, '')}`
  if (w.kind === 'email') return safeHref(`mailto:${w.value}`)
  return w.kind === 'link' ? safeHref(/^[a-z][a-z\d+.-]*:/i.test(w.value) ? w.value : `https://${w.value}`) : null
}
