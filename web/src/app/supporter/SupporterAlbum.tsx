// The album (OpenSpec change supporting-member, "The stamp and the album"): the stamps a
// member has, and which one shows beside their name.
import { useState, type PointerEvent } from 'react'
import { t } from '../../lib/i18n'
import { readLook, setLook, shownStamp, STAMP_YEARS, stampsOf, type Badge, type StampId } from '../../lib/supporter'
import type { UserPrefs } from '../../lib/types'
import { Dialog } from '../../ui'
import { act } from '../actionError'
import { sheen } from './inks'
import { Stamp, stampName } from './stamps'

/** A stamp that leans towards the pointer and catches the light. */
function ShinyStamp({ id }: { id: StampId }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
  }
  const light = at ?? { x: 0.25, y: 0.15 }
  return (
    <div className="touch-pan-y" onPointerMove={move} onPointerLeave={() => setAt(null)}>
      <div className="sm-tilt relative" style={{ transform: at ? `perspective(600px) rotateY(${(at.x - 0.5) * 26}deg) rotateX(${(0.5 - at.y) * 26}deg)` : 'none' }}>
        <Stamp id={id} width={168} />
        <span aria-hidden="true" className="pointer-events-none absolute" style={{ inset: '7.5% 9.4%', mixBlendMode: 'screen', opacity: at ? 0.75 : 0.25, background: sheen(light.x, light.y) }} />
      </div>
    </div>
  )
}

export default function SupporterAlbum({ badge, prefs, onClose }: { badge: Badge; prefs: Partial<UserPrefs>; onClose: () => void }) {
  const shown = shownStamp(badge, readLook(prefs))
  const have = stampsOf(badge)
  const next = STAMP_YEARS.find((y) => !have.includes(y) && Number(y) > badge.year)
  return (
    <Dialog title={t('Your stamps')} onClose={onClose} size="md" testId="supporter-album">
      <div className="flex flex-col items-center gap-6 p-6 sm:flex-row sm:gap-10">
        <ShinyStamp id={shown} />
        <div className="min-w-0 max-sm:text-center">
          <p className="mb-3 text-h2 text-strong" aria-live="polite">{stampName(shown)}</p>
          <div role="group" aria-label={t('Stamp beside my name')} className="flex flex-wrap gap-2 max-sm:justify-center">
            {have.map((id) => (
              <button key={id} type="button" aria-pressed={id === shown} aria-label={stampName(id)} data-supporter-stamp={id}
                onClick={() => act(setLook(prefs, { stamp: id }))}
                className={`rounded-control p-2 focus-visible:outline-2 focus-visible:outline-focus ${id === shown ? 'bg-selected' : 'hover:bg-hover'}`}><Stamp id={id} width={52} /></button>
            ))}
            {next && <span aria-hidden="true" className="m-2 flex h-[65px] w-[52px] items-center justify-center border border-dashed border-default text-meta text-muted">{next}</span>}
          </div>
        </div>
      </div>
    </Dialog>
  )
}
