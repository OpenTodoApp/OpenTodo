import type { RefObject } from 'react'
import { inlineDelta } from '../../lib/direction'
import { writeString } from '../../lib/deviceStorage'
import { t } from '../../lib/i18n'
import { showBulkToast } from '../bulk/toastStore'
import { prefersReducedMotion } from '../motion'

/** One-time gesture hint. Large lists can mount their first row a few frames later. */
export function showSwipeCue(root: RefObject<HTMLElement | null>, key: string, take: (row: HTMLElement) => HTMLElement[]) {
  let tries = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const look = () => {
    const first = root.current?.querySelector<HTMLElement>('[data-swipeable]')
    if (!first) { if (++tries < 10) timer = setTimeout(look, 50); return }
    const children = take(first)
    writeString(key, '1')
    if (!prefersReducedMotion()) {
      const peek = inlineDelta(40, first)
      for (const c of children) c.animate?.([{ transform: 'translateX(0)' }, { transform: `translateX(${peek}px)` }, { transform: 'translateX(0)' }], { duration: 400, easing: 'ease-in-out' })
    }
    showBulkToast(t("Swipe right to complete, left to schedule. Also in a task's menu."), null)
  }
  look()
  return () => clearTimeout(timer)
}
