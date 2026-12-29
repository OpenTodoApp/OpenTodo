// "Your look in <workspace>" (OpenSpec change workspace-look, design D1): in
// Settings → Workspaces → General, for every member. A theme per side, a picture
// on this device and the browser tab title; each starts as "Same as Appearance".
// The themes and the title are the person's own synced preferences (D2); the
// picture stays on the device (D3). Lazy: it lists the theme catalogue.
import { useState } from 'react'
import { BUILTIN_THEMES, customChoice, instanceChoice, type Side } from '../lib/theme/choice'
import { useInstanceThemes } from '../lib/theme/choice'
import { useCustomThemeList } from '../lib/theme/custom'
import { useUserPrefsRow } from '../lib/localData'
import { chooseBackgroundPicture, chooseBackgroundPreset, removeWorkspacePicture, setWorkspacePictureMode, useWorkspacePicture } from '../lib/backgroundPictureFile'
import { BACKGROUND_PICTURE_MODES, type BackgroundPictureMode, type PictureError } from '../lib/backgroundPicture'
import { TITLE_MAX, workspaceThemes, workspaceTitle } from '../lib/workspaceLook'
import { resetWorkspaceLook, setWorkspaceTheme, setWorkspaceTitle } from '../lib/workspaceLookEdit'
import type { Workspace } from '../lib/types'
import { Button, ErrorText, Input, Select, SettingRow, SettingsSection } from '../ui'
import { msg, t, translatedMap } from '../lib/i18n'
import { BackgroundGallery } from './BackgroundGallery'
import type { BackgroundPresetId } from '../lib/backgroundPresets'
import { act } from './actionError'
import { composing } from '../lib/composeKey'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { useCatalogue, type CatalogueModule } from './themeCatalogue'
import { themeName } from './ThemeRow'

const SAME = '*'
const SIDE_LABEL = translatedMap<Side>({ light: msg('Light theme'), dark: msg('Dark theme') })
const PICTURE_LABEL = translatedMap<BackgroundPictureMode>({ off: msg('Off'), veil: msg('Veil'), header: msg('Header') })
const PICTURE_ERROR = translatedMap<PictureError>({
  file: msg('Choose a JPEG, PNG or WebP picture under 15 MB.'),
  storage: msg("This device couldn't keep that picture. Try a smaller one."),
  download: msg("Couldn't load that picture. Try again when you're online."),
})

interface Option { value: string; label: string }

/** The themes of a side as Appearance offers them: OpenTodo's, the palettes, the server's, the person's own. */
function themeOptions(side: Side, c: CatalogueModule | null, own: readonly { id: string; doc: { kind: string; name: string } }[], inst: ReturnType<typeof useInstanceThemes>): Option[] {
  const out: Option[] = BUILTIN_THEMES.filter((b) => b.kind === side).map((b) => ({ value: '', label: themeName(b.id, null) }))
  const palettes = (c?.CATALOGUE ?? []).filter((e) => e.kind === side).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  out.push(...palettes.map((e) => ({ value: `builtin:${e.id}`, label: e.name })))
  out.push(...inst.themes.filter((x) => x.kind === side).map((x) => ({ value: instanceChoice(x.id), label: x.doc.name })))
  out.push(...own.filter((x) => x.doc.kind === side).map((x) => ({ value: customChoice(x.id), label: x.doc.name })))
  return out
}

export default function WorkspaceLook({ ws }: { ws: Workspace }) {
  const row = useUserPrefsRow()
  const catalogue = useCatalogue()
  const custom = useCustomThemeList()
  const inst = useInstanceThemes()
  const own = workspaceThemes(row, ws.id)
  const title = workspaceTitle(row, ws.id)
  const pic = useWorkspacePicture(ws.id)
  const copy = cardCopy('workspace-look')
  const changed = own.light !== undefined || own.dark !== undefined || !!title || pic.mode !== null
  return (
    <SettingsSection {...copy} level={3} id="workspace-look" testId="workspace-look" title={t('Your look in {name}', { name: ws.name })}>
      {(['light', 'dark'] as const).map((side) => {
        const options = themeOptions(side, catalogue, custom, inst)
        const value = own[side]
        // A choice this device cannot list (a theme that is gone, a newer value) shows as stored, by its value.
        const known = value === undefined || options.some((o) => o.value === value)
        return (
          <SettingRow key={side} label={SIDE_LABEL[side]} htmlFor={`workspace-look-${side}`} control={
            <Select id={`workspace-look-${side}`} value={value ?? SAME} data-workspace-look={side}
              onChange={(e) => act(setWorkspaceTheme(ws.id, side, e.target.value === SAME ? null : e.target.value))}>
              <option value={SAME}>{t('Same as Appearance')}</option>
              {!known && <option value={value}>{value}</option>}
              {options.map((o) => <option key={o.value || 'default'} value={o.value}>{o.label}</option>)}
            </Select>
          } />
        )
      })}
      <PictureRow ws={ws} mode={pic.mode} picture={pic.picture} preset={pic.preset} />
      <TitleRow key={`${ws.id}:${title}`} ws={ws} title={title} onSave={(v) => act(setWorkspaceTitle(ws.id, v))} />
      {changed && (
        <div className="flex justify-end py-3">
          <Button variant="ghost" size="sm" data-workspace-look-reset
            onClick={() => { setWorkspacePictureMode(ws.id, null); act(resetWorkspaceLook(ws.id)) }}>
            {t('Reset')}
          </Button>
        </div>
      )}
    </SettingsSection>
  )
}

/** The workspace's picture on this device: Same as Appearance, or its own with Off, Veil or Header (D3), chosen from the same pictures (background-presets D3). */
function PictureRow({ ws, mode, picture, preset }: { ws: Workspace; mode: BackgroundPictureMode | null; picture: string | null; preset: BackgroundPresetId | null }) {
  const [error, setError] = useState<PictureError | null>(null)
  const modes = picture ? BACKGROUND_PICTURE_MODES : (['off'] as const)
  const copy = rowCopy('appearance', 'backgroundPicture')
  return (
    <div className="space-y-3 py-4" data-workspace-look-picture-row>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
        <div className="min-w-0">
          <label htmlFor="workspace-look-picture" className="block text-body font-medium text-strong">{copy.label}</label>
          {copy.description && <p className="mt-1 text-meta leading-relaxed text-muted">{copy.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Select id="workspace-look-picture" className="min-w-44" value={mode ?? SAME} data-workspace-look="picture"
            onChange={(e) => setWorkspacePictureMode(ws.id, e.target.value === SAME ? null : e.target.value as BackgroundPictureMode)}>
            <option value={SAME}>{t('Same as Appearance')}</option>
            {modes.map((m) => <option key={m} value={m}>{PICTURE_LABEL[m]}</option>)}
          </Select>
          {picture && <Button variant="ghost" size="sm" onClick={() => { setError(null); removeWorkspacePicture(ws.id) }}>{t('Remove picture')}</Button>}
        </div>
      </div>
      <BackgroundGallery picture={picture} preset={preset} testId="workspace-look-picture"
        onPreset={async (id) => setError(await chooseBackgroundPreset(id, ws.id))}
        onFile={async (file) => setError(await chooseBackgroundPicture(file, ws.id))} />
      {error && <ErrorText role="alert">{PICTURE_ERROR[error]}</ErrorText>}
    </div>
  )
}

/** The browser tab title (D4): saved when the field is left or Enter is pressed; empty drops it. */
function TitleRow({ ws, title, onSave }: { ws: Workspace; title: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(title)
  const save = () => { if (draft.trim() !== title) onSave(draft) }
  return (
    <SettingRow label={t('Tab title')} htmlFor="workspace-look-title"
      control={
        <Input id="workspace-look-title" className="w-48 sm:w-56" value={draft} maxLength={TITLE_MAX} placeholder={ws.name} data-workspace-look="title"
          onChange={(e) => setDraft(e.target.value)} onBlur={save}
          onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} />
      } />
  )
}
