// The stamps and the postmark (OpenSpec change supporting-member, design D2 and D6): a new
// drawing each year around the same tray and tick, and two special ones. All inline SVG.
import { useId, type ReactNode } from 'react'
import { formatDateParts } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { StampId } from '../../lib/supporter'
import { DEEP_SEA, INK, LEAF, PAPER, PAPER_EDGE, PEACH, ROSE, SKY, STAMP_INKS, SUN } from './inks'
import './supporter.css'

export const TRAY = 'M6 11.5 4.5 13v4.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V13L18 11.5'
export const TICK = 'm8 8 4 4 7.5-7.5'

const SCENE: Record<StampId, ReactNode> = {
  2026: <path d="M48 20v7M28 27l4 6M68 27l-4 6M17 43l7 3M79 43l-7 3" strokeWidth="2" />,
  2027: <><path d="M33 18a9 9 0 1 0 9 13 8 8 0 0 1-9-13Z" fill={SUN} stroke="none" /><path d="M56 19v4M54 21h4M76 24v3M74.5 25.500h3M20 44v3M18.5 45.500h3M78 47v3M76.5 48.500h3" strokeWidth="1.5" /></>,
  2028: <><path d="M66.75 40.250c0-9 5-14 14-14 0 9-5 14-14 14Z" fill={LEAF} stroke="none" /><path d="M38 49c-8 0-12-4-12-12 8 0 12 4 12 12Z" fill={LEAF} stroke="none" /><circle cx="36" cy="22" r="3" fill={SUN} stroke="none" /><path d="M36 15v2M36 27v2M29 22h2M41 22h2" stroke={SUN} strokeWidth="1.5" /></>,
  2029: <><circle cx="30" cy="28" r="7" fill={PEACH} stroke="none" /><path d="M60 21c2-3 5-3 6 0 1-3 4-3 6 0" strokeWidth="1.5" /></>,
  // First day: the bunting of an opening.
  first: <><path d="M9 15q39 20 78 0" strokeWidth="1.5" /><g stroke="none"><path d="m15 18 9 3.500-6 7.500Z" fill={SUN} /><path d="m29 22.500 10 1.800-6 8Z" fill={ROSE} /><path d="m43 24.800 10 0-5 9Z" fill={SKY} /><path d="m57 24.300 10-1.800-4 9.800Z" fill={LEAF} /><path d="m72 21.500 9-3.500-3 11Z" fill={PEACH} /></g></>,
  // Helping hand: sparks around the work.
  helper: <><path d="M30 17q1.500 8.500 10 10-8.500 1.500-10 10-1.500-8.500-10-10 8.500-1.500 10-10Z" fill={SUN} stroke="none" /><path d="M57 15q.8 4.700 5.500 5.500-4.700.8-5.500 5.500-.8-4.700-5.500-5.500 4.700-.8 5.500-5.500Z" fill={ROSE} stroke="none" /><path d="M76 31v4M74 33h4M17 47v4M15 49h4" strokeWidth="1.5" /></>,
}
const SEA = <><path d="M9 74c6.500-6 13 0 19.500 0s13-6 19.500 0 13 6 19.500 0 13-6 19.500 0v37H9Z" fill={DEEP_SEA} stroke="none" /><path d="M9 74c6.500-6 13 0 19.500 0s13-6 19.500 0 13 6 19.500 0 13-6 19.500 0" strokeWidth="2" /></>
const HEART = 'M48 104c-6-4.200-9-7.200-9-10.800a4.700 4.700 0 0 1 9-2 4.700 4.700 0 0 1 9 2c0 3.600-3 6.600-9 10.800Z'

const HOLES: [number, number][] = []
for (let x = 0; x <= 96; x += 8) HOLES.push([x, 0], [x, 120])
for (let y = 8; y < 120; y += 8) HOLES.push([0, y], [96, y])

export function stampName(id: StampId): string {
  switch (id) {
    case '2026': return t('Sunrise, {year}', { year: id })
    case '2027': return t('Night, {year}', { year: id })
    case '2028': return t('Garden, {year}', { year: id })
    case '2029': return t('Sea, {year}', { year: id })
    case 'first': return t('First day')
    case 'helper': return t('Helping hand')
  }
}

/** The drawing, 96 by 120; `small` leaves only the mark, for the one beside a name. */
export function StampArt({ id, small = false }: { id: StampId; small?: boolean }) {
  const mask = useId()
  const { ground, light } = STAMP_INKS[id]
  return (
    <g>
      <mask id={mask}><rect width="96" height="120" fill={PAPER} />{!small && HOLES.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill={INK} style={{ fill: 'black' }} />)}</mask>
      <rect width="96" height="120" fill={PAPER} mask={`url(#${mask})`} />
      <rect x="9" y="9" width="78" height="102" fill={ground} />
      <g fill="none" stroke={light} strokeLinecap="round" strokeLinejoin="round">
        {!small && SCENE[id]}
        <g transform={small ? 'translate(9 21) scale(3.25)' : 'translate(18 29) scale(2.5)'} strokeWidth={small ? 2.6 : 2}><path d={TRAY} stroke={PAPER} /><path d={TICK} /></g>
        {!small && id === '2029' && SEA}
        {!small && id === 'helper' && <path d={HEART} fill={ROSE} stroke="none" />}
      </g>
      {!small && id !== 'helper' && <text x="48" y="103" textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="1.5" fill={PAPER}>{id === 'first' ? '№ 1' : id}</text>}
    </g>
  )
}

export function Stamp({ id, width = 96 }: { id: StampId; width?: number }) {
  return (
    <svg viewBox="0 0 96 120" width={width} height={width * 1.25} aria-hidden="true" className="shrink-0 overflow-visible" style={PAPER_EDGE}>
      <StampArt id={id} small={width < 40} />
    </svg>
  )
}

/** The day on a postmark, short: 28 DEC. */
export const postmarkDay = (iso: string): string => formatDateParts(iso, { day: 'numeric', month: 'short' }).replace(/\./g, '').toUpperCase()

export const THANKS = 'OPENTODO · THANK YOU · '

/** A round postmark, 80 by 80, in the current colour. */
export function PostmarkArt({ around, day, waves }: { around: string; day: string; waves?: 'before' | 'after' }) {
  const id = useId()
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="40" cy="40" r="37" /><circle cx="40" cy="40" r="23" strokeWidth="1.2" />
      <path id={id} d="M40 67.500a27.500 27.500 0 1 1 .01 0" stroke="none" />
      <text fontSize="8.5" fontWeight="700" fill="currentColor" stroke="none"><textPath href={`#${id}`} textLength="166" lengthAdjust="spacing">{around}</textPath></text>
      <text x="40" y="38" textAnchor="middle" fontSize={Math.min(9.5, 58 / day.length)} fontWeight="700" fill="currentColor" stroke="none">{day}</text>
      <path d="m33 47 5 5 9-9" strokeWidth="2.4" />
      {waves && [24, 35, 46, 57].map((y) => <path key={y} d={`M${waves === 'before' ? -48 : 80} ${y}q6-6 12 0t12 0 12 0 12 0`} />)}
    </g>
  )
}

/**
 * A stamp cancelled across its corner: dark on the paper, white on the picture. `letter`
 * puts the stamp at the end with the waves before it, as on an envelope.
 */
export function PostedStamp({ id, day, width = 200, animate = false, letter = false }: { id: StampId; day: string; width?: number; animate?: boolean; letter?: boolean }) {
  const clip = useId()
  const x = letter ? 100 : 10
  const press = animate ? 'sm-press' : ''
  const mark = (
    <g transform={letter ? 'rotate(-10 90 48) translate(56 14)' : 'rotate(-10 110 48) translate(64 6)'}>
      <PostmarkArt around={THANKS} day={postmarkDay(day)} waves={letter ? 'before' : 'after'} />
    </g>
  )
  return (
    <svg viewBox="0 0 206 140" width={width} height={width * 0.68} aria-hidden="true" className="max-w-full shrink-0 overflow-visible">
      <clipPath id={`${clip}p`}><rect x={x} y="10" width="96" height="120" /></clipPath>
      <clipPath id={`${clip}a`}><rect x={x + 9} y="19" width="78" height="102" /></clipPath>
      <g className={`${letter ? '' : 'text-muted'} ${press}`}>{mark}</g>
      <g className={animate ? 'sm-land' : ''} style={PAPER_EDGE}><g transform={`translate(${x} 10)`}><StampArt id={id} /></g></g>
      <g clipPath={`url(#${clip}p)`} style={{ color: INK }}><g className={press}>{mark}</g></g>
      <g clipPath={`url(#${clip}a)`} style={{ color: PAPER }}><g className={press}>{mark}</g></g>
    </svg>
  )
}
