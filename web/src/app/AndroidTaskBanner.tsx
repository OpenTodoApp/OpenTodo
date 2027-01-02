import { useState, type ReactNode } from 'react'
import { androidTaskIntent, taskPageId } from '../lib/appBanner'
import { isInstalled } from '../lib/firstDay'
import { t } from '../lib/i18n'
import { shell } from '../lib/shell'
import { pendingCompleteLink } from '../lib/shellActions'
import { BrandMark, IconButton, LinkButton } from '../ui'

function androidBrowser() {
  const ua = navigator.userAgent
  return /Android/.test(ua) && !/; wv\)/.test(ua) && !shell() && !isInstalled()
}

/** Give the banner its own row, like DemoBanner. Only the banner remounts on task changes. */
export function AndroidTaskPage({ id, children }: { id?: string; children: ReactNode }) {
  if (!androidBrowser()) return children
  return (
    <div className={id ? 'flex h-full flex-col' : 'contents'}>
      {id && <AndroidTaskBanner key={id} />}
      <div className={id ? 'min-h-0 flex-1' : 'contents'}>{children}</div>
    </div>
  )
}

/** Also available before browser sign-in. While a question is modal its action must be inside it. */
export function AndroidTaskBanner({ confirming }: { confirming?: string }) {
  const [dismissed, dismiss] = useState(false)
  // handleShellUrl removes the flag before waiting for sync. Remember it for this task only.
  const [complete] = useState(() => new URLSearchParams(location.search).has('complete'))
  const pending = pendingCompleteLink.use()
  if (dismissed || !androidBrowser()) return null
  if (confirming ? confirming !== pending || confirming !== taskPageId(location.pathname) : pending) return null
  const href = androidTaskIntent(new URL(location.href), !!confirming || complete)
  if (!href) return null
  const label = t('Open in OpenTodo')
  const action = (
    <LinkButton href={href} rel="noreferrer" variant="ghost" className="min-w-0 flex-1 text-accent">
      <BrandMark size={24} variant="colour" />{label}
    </LinkButton>
  )
  if (confirming) return action
  return (
    <div role="region" aria-label={label} className="flex shrink-0 items-center gap-1 border-b border-default bg-surface px-2 py-1 print:hidden">
      {action}
      <IconButton icon="x" label={t('Dismiss')} onClick={() => dismiss(true)} />
    </div>
  )
}
