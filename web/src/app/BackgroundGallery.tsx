// The pictures to choose from for the background (OpenSpec change background-presets, D3):
// a tile for a picture of one's own first, then the ones that come with OpenTodo. Used by
// Settings → Appearance and by a workspace's own look; the caller keeps and removes.
import { useRef } from 'react'
import { BACKGROUND_PRESET_IDS, BACKGROUND_PRESET_NAME, backgroundPresetUrl, type BackgroundPresetId } from '../lib/backgroundPresets'
import { t } from '../lib/i18n'
import { Icon, Tooltip } from '../ui'

const TILE = 'relative aspect-video w-full overflow-hidden rounded-control border outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus'
const ring = (on: boolean) => (on ? 'border-accent ring-2 ring-accent' : 'border-default hover:border-strong')

export function BackgroundGallery({ picture, preset, onPreset, onFile, testId }: {
  /** The kept picture, shown in the first tile when it is one's own. */
  picture: string | null
  /** The picture that comes with OpenTodo kept now, if it is one. */
  preset: BackgroundPresetId | null
  onPreset: (id: BackgroundPresetId) => void
  onFile: (file: File) => void
  testId: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const own = !!picture && !preset
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" data-testid={testId}>
      <Tooltip label={t('Your own picture')}>
        <button type="button" aria-pressed={own} aria-label={t('Your own picture')}
          data-background-tile="own" className={`${TILE} ${ring(own)} ${own ? '' : 'border-dashed bg-sunken text-muted'}`}
          onClick={() => input.current?.click()}>
          {own
            ? <img src={picture} alt="" className="h-full w-full object-cover" />
            : <span className="flex h-full w-full items-center justify-center"><Icon name="upload" size="sm" /></span>}
        </button>
      </Tooltip>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" tabIndex={-1} aria-hidden="true"
        data-testid={`${testId}-file`} onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }} />
      {BACKGROUND_PRESET_IDS.map((id) => {
        const on = preset === id
        return (
          <Tooltip key={id} label={BACKGROUND_PRESET_NAME[id]}>
            <button type="button" aria-pressed={on} aria-label={BACKGROUND_PRESET_NAME[id]}
              data-background-tile={id} className={`${TILE} ${ring(on)} bg-sunken`} onClick={() => onPreset(id)}>
              <img src={backgroundPresetUrl(id, 'tile')} alt="" loading="lazy" decoding="async" width={320} height={180} className="h-full w-full object-cover" />
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
