// The thank-you postcard (OpenSpec change supporting-member, "The postcard"): turned over
// on screen, and saved as a picture drawn on the device.
import { useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { saveFile } from '../../lib/saveFile'
import { firstStamp, type Badge } from '../../lib/supporter'
import { useAction } from '../../lib/useAction'
import { Button, Dialog, ErrorText } from '../../ui'
import { HILL, INK, PAPER, PAPER_EDGE, POSTMARK, RULE, STAMP_INKS, VALLEY } from './inks'
import { firstName, letterWords } from './letter'
import { PostmarkArt, postmarkDay, StampArt, THANKS, TICK, TRAY } from './stamps'

const W = 540
const H = 360
const FONT = 'Inter, system-ui, sans-serif'
/** Shrinks a line that would not fit its width (about 0.55 em a letter). */
const fit = (text: string, width: number, size: number) => Math.min(size, width / (Math.max(text.length, 1) * 0.55))

/** Both faces, one under the other, as one PNG. */
async function picture(faces: SVGSVGElement[]): Promise<Blob> {
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale * faces.length
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  for (const [i, face] of faces.entries()) {
    const copy = face.cloneNode(true) as SVGSVGElement
    copy.setAttribute('width', String(W * scale))
    copy.setAttribute('height', String(H * scale))
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
    await img.decode()
    ctx.drawImage(img, 0, i * H * scale, W * scale, H * scale)
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'))
}

export default function SupporterPostcard({ name, badge, onClose }: { name: string; badge: Badge; onClose: () => void }) {
  const [back, setBack] = useState(false)
  const front = useRef<SVGSVGElement>(null)
  const reverse = useRef<SVGSVGElement>(null)
  const { busy, error, run } = useAction()
  const words = letterWords()
  const lines = [words.dear(firstName(name)), '', ...words.card.back]
  const since = t('Supporting member since {year}', { year: String(badge.year) })
  const { ground, light } = STAMP_INKS['2026']
  const face = 'absolute inset-0 overflow-hidden rounded-card [backface-visibility:hidden]'
  const save = () => void run(async () => {
    if (front.current && reverse.current) await saveFile(await picture([front.current, reverse.current]), 'opentodo-postcard.png')
  })
  return (
    <Dialog title={t('Postcard')} onClose={onClose} size="lg" testId="supporter-postcard">
      <div className="flex flex-col items-center gap-5 p-4 pb-6">
        <div className="w-full max-w-[34rem]" style={{ perspective: '1400px', ...PAPER_EDGE }}>
          <div className="sm-flip relative aspect-[1.5] w-full [transform-style:preserve-3d]" style={{ transform: back ? 'rotateY(180deg)' : 'none' }}>
            <div className={face} aria-hidden={back}>
              <svg ref={front} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={words.card.front} lang={words.lang} fontFamily={FONT} className="h-full w-full">
                <rect width={W} height={H} fill={PAPER} /><rect x="14" y="14" width="512" height="332" fill={ground} />
                <g stroke={light} strokeWidth="4" strokeLinecap="round" strokeOpacity="0.7"><path d="M270 40v26M160 66l14 24M380 66l-14 24M88 142l26 13M452 142l-26 13" /></g>
                <path d="M14 262c90-46 170-40 256-12s170 26 256-16v112H14Z" fill={HILL} /><path d="M14 300c120-34 210-8 300 2s150 0 212-20v64H14Z" fill={VALLEY} />
                <g transform="translate(174 62) scale(8)" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={TRAY} stroke={PAPER} /><path d={TICK} stroke={light} /></g>
                <text x="270" y="318" textAnchor="middle" fontSize="27" fontWeight="700" fill={PAPER}>{words.card.front}</text>
              </svg>
            </div>
            <div className={face} aria-hidden={!back} style={{ transform: 'rotateY(180deg)' }}>
              <svg ref={reverse} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={[...lines.filter(Boolean), 'Raffaele'].join(' ')} lang={words.lang} fontFamily={FONT} className="h-full w-full">
                <rect width={W} height={H} fill={PAPER} />
                <path d="M282 34v292" stroke={RULE} strokeWidth="1.5" />
                <g fill={INK}>
                  {lines.map((line, i) => line && <text key={i} x="34" y={62 + i * 26} fontSize={fit(line, 236, 17)}>{line}</text>)}
                  <text x="34" y="300" fontSize="20" fontWeight="650" fontStyle="italic">Raffaele</text>
                </g>
                <g transform="translate(424 30) scale(.86)"><StampArt id={firstStamp(badge)} /><rect width="96" height="120" fill="none" stroke={RULE} strokeWidth="0.6" /></g>
                <g transform="rotate(-10 376 72) translate(318 34)" style={{ color: POSTMARK }}><PostmarkArt around={THANKS} day={postmarkDay(badge.day)} /></g>
                <path d="M312 240h196M312 280h196" stroke={RULE} strokeWidth="1.5" />
                <g fill={INK}><text x="314" y="231" fontSize={fit(name, 192, 17)}>{name}</text><text x="314" y="271" fontSize={fit(since, 192, 17)}>{since}</text></g>
              </svg>
            </div>
          </div>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="flex flex-wrap justify-center gap-2">
          <Button icon="rotate-ccw" onClick={() => setBack(!back)} data-supporter-turn>{t('Turn over')}</Button>
          <Button icon="download" busy={busy} onClick={save} data-supporter-save>{t('Save picture')}</Button>
        </div>
      </div>
    </Dialog>
  )
}
