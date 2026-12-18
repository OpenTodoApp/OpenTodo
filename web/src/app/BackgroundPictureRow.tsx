// Settings → Appearance → Background picture (OpenSpec change background-picture): a picture of
// the person's own behind the sidebar and the page, on this device only. Off, one picture behind
// both ("Whole screen"), or the picture in the sidebar and in the page each ("Sidebar and page");
// an opacity slider once a picture is chosen.
import { useId, useRef, useState } from 'react'
import { Button, ErrorText, SettingRow } from '../ui'
import { msg, t, translatedMap } from '../lib/i18n'
import { rowCopy } from '../lib/settingsCopy'
import {
  BACKGROUND_PICTURE_MODES, MAX_OPACITY, MIN_OPACITY, removeBackgroundPicture, setBackgroundPictureFile, setBackgroundPictureMode,
  setBackgroundPictureOpacity, useBackgroundPictureChoice, useBackgroundPictureData, type BackgroundPictureMode, type PictureError,
} from '../lib/backgroundPicture'
import { SegmentedControl } from '../ui/SegmentedControl'

const MODE_LABEL = translatedMap<BackgroundPictureMode>({ off: msg('Off'), screen: msg('Whole screen'), panes: msg('Sidebar and page') })
const ERROR_TEXT = translatedMap<PictureError>({
  type: msg('Choose a picture file, such as a JPEG, PNG or WebP.'),
  size: msg('That file is too large. Choose one under 15 MB.'),
  read: msg("That picture couldn't be read. Try another."),
  storage: msg("This device couldn't keep that picture. Try a smaller one."),
})

export function BackgroundPictureRow() {
  const choice = useBackgroundPictureChoice()
  const data = useBackgroundPictureData()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<PictureError | null>(null)
  const sliderId = useId()
  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(await setBackgroundPictureFile(file))
    if (input.current) input.current.value = ''
  }
  const options = BACKGROUND_PICTURE_MODES.map((id) => ({ id, label: MODE_LABEL[id] }))
  return (
    <SettingRow id="appearance-background-picture" {...rowCopy('appearance', 'backgroundPicture')} stack
      control={(
        <div className="flex min-w-0 flex-col gap-3 sm:items-end">
          {data && <SegmentedControl label={t('Background picture')} options={options} value={choice.mode} onChange={setBackgroundPictureMode} />}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>{data ? t('Replace picture') : t('Choose picture')}</Button>
            {data && <Button variant="ghost" size="sm" onClick={() => { setError(null); removeBackgroundPicture() }}>{t('Remove picture')}</Button>}
            <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="background-picture-file"
              onChange={(e) => void pick(e.target.files?.[0])} />
          </div>
          {data && choice.mode !== 'off' && (
            <div className="flex items-center gap-3">
              <label htmlFor={sliderId} className="text-meta text-muted">{t('Opacity')}</label>
              <input id={sliderId} type="range" min={MIN_OPACITY} max={MAX_OPACITY} step={1} value={choice.opacity} className="min-w-0 flex-1 accent-(--ot-accent) sm:w-40"
                aria-valuetext={`${choice.opacity}%`} onChange={(e) => setBackgroundPictureOpacity(Number(e.target.value))} />
              <span className="w-10 text-meta text-muted tabular-nums" aria-hidden="true">{choice.opacity}%</span>
            </div>
          )}
          {error && <ErrorText role="alert">{ERROR_TEXT[error]}</ErrorText>}
        </div>
      )} />
  )
}
