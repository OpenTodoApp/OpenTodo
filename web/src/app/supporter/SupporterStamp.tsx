// The stamp at the end of the account row (OpenSpec change supporting-member): opens the album.
import { Suspense, useState } from 'react'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { readBadge, readLook, shownStamp } from '../../lib/supporter'
import type { UserPrefs } from '../../lib/types'
import { Tooltip } from '../../ui'
import { Stamp } from './stamps'

const SupporterAlbum = lazy(() => import('./SupporterAlbum'))

export default function SupporterStamp({ prefs, className }: { prefs: Partial<UserPrefs>; className: string }) {
  const [open, setOpen] = useState(false)
  const badge = readBadge(prefs.supporter)
  const look = readLook(prefs)
  if (!badge || !look.name) return null
  return (
    <>
      <Tooltip label={t('Your stamps')}>
        <button type="button" aria-label={t('Your stamps')} aria-haspopup="dialog" onClick={() => setOpen(true)} data-supporter-worn
          className={`sm-worn-link flex items-center justify-center rounded-control hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus ${className}`}>
          <span className="sm-worn inline-flex"><Stamp id={shownStamp(badge, look)} width={16} /></span>
        </button>
      </Tooltip>
      {open && <Suspense fallback={null}><SupporterAlbum badge={badge} prefs={prefs} onClose={() => setOpen(false)} /></Suspense>}
    </>
  )
}
