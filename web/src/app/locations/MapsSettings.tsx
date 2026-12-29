// Map settings (OpenSpec change task-locations, "Map switches"): the owner's
// server-wide switch and providers in Settings → Server, read-only where an
// OPENTODO_MAPS* variable sets them, and each user's own switch in Settings →
// General (synced as user_prefs.maps).
import { useEffect, useState } from 'react'
import { api, isNetworkError, type MapResult, type MapsSetting } from '../../lib/api'
import { useFeature } from '../../lib/features'
import { refreshMapsAvailable, setMapsChoice, setMapsPref, useMapsChoice, useMapsPref, validMapsTemplate, type MapsApp } from '../../lib/locations'
import { Button, Field, Icon, Input, Notice, RadioGroup, Select, SettingRow, SettingsSection, Switch } from '../../ui'
import { cardCopy } from '../../lib/settingsCopy'
import { composing } from '../../lib/composeKey'
import { currentLanguage, t } from '../../lib/i18n'
import { act } from '../actionError'
import { messageOf } from '../../lib/errorText'
import { LocationMap } from './LocationMap'

type TilesChoice = 'default' | 'own'
type SearchChoice = 'photon' | 'photon-own' | 'geoapify'
/** What Test said (settings-see-and-try D6): it worked, with what it saw, or what failed and what to put back. */
type Tried = { ok: true; line: string } | { ok: false; line: string; putBack: () => void; name: string }
/** The sample place the preview shows until a Test search finds its own (settings-see-and-try D3). */
const SAMPLE: MapResult = { name: 'Roma', address: '', lat: 41.8933, lon: 12.4829 }

/**
 * Settings → Server → Maps (owner only; settings-see-and-try D6): the switch, then the map
 * style and the address search as choice cards. A known provider saves when chosen; an
 * address or key of the owner's own saves with Test, which then loads the style or runs a
 * sample search through this server's map routes and says in one line whether it worked.
 * A choice set by an OPENTODO_MAPS* variable is read-only and says so.
 */
export function MapsServerPanel() {
  const [s, setS] = useState<MapsSetting | null>(null)
  const [tiles, setTiles] = useState('')
  const [geocoder, setGeocoder] = useState('')
  const [tilesChoice, setTilesChoice] = useState<TilesChoice>('default')
  // Address search (address-search-key): Photon, free and keyless, a Photon of the owner's,
  // or Geoapify with the owner's key, which is written once and never shown again.
  const [search, setSearch] = useState<SearchChoice>('photon')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [tried, setTried] = useState<{ tiles?: Tried; search?: Tried }>({})
  const [busy, setBusy] = useState<'tiles' | 'search' | null>(null)
  const [found, setFound] = useState<MapResult>(SAMPLE)
  const show = (v: MapsSetting) => {
    setS(v)
    // The server answers with the address in effect, its default filled in: only another address is the owner's own.
    const ownTiles = v.tiles_url !== v.defaults.tiles_url
    const ownSearch = v.geocoder_url !== v.defaults.geocoder_url
    setTiles(ownTiles ? v.tiles_url : '')
    setGeocoder(ownSearch ? v.geocoder_url : '')
    setTilesChoice(ownTiles ? 'own' : 'default')
    setSearch(v.geocoder === 'geoapify' ? 'geoapify' : ownSearch ? 'photon-own' : 'photon')
    setKey('')
  }
  useEffect(() => {
    api.getMapsSetting().then(show, (err) => setError(isNetworkError(err) ? t('Connect to change the map settings.') : messageOf(err)))
  }, [])
  const save = async (next: Parameters<typeof api.putMapsSetting>[0]): Promise<boolean> => {
    setError('')
    try {
      show(await api.putMapsSetting(next))
      await refreshMapsAvailable()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    }
  }
  const locked = (f: string) => !!s?.locked.includes(f)
  const byVariable = (name: string) => t('Set by {variable}', { variable: name })
  if (!s) return error ? <Notice tone="danger">{error}</Notice> : null
  const enabled = s.enabled
  const chooseTiles = (v: TilesChoice) => {
    setTilesChoice(v)
    setTried((x) => ({ ...x, tiles: undefined }))
    if (v === 'default' && s.tiles_url !== s.defaults.tiles_url) act(save({ enabled, tiles_url: '' }))
  }
  const chooseSearch = (v: SearchChoice) => {
    setSearch(v)
    setTried((x) => ({ ...x, search: undefined }))
    if (v === 'photon' && (s.geocoder !== 'photon' || s.geocoder_url !== s.defaults.geocoder_url)) act(save({ enabled, geocoder: 'photon', geocoder_url: '' }))
  }
  const tryTiles = async () => {
    setBusy('tiles')
    try {
      if (!(await save({ enabled, tiles_url: tiles.trim() === s.defaults.tiles_url ? '' : tiles.trim() }))) return
      const started = performance.now()
      try {
        await api.mapStyle()
        setTried((x) => ({ ...x, tiles: { ok: true, line: t('Saved. The map loaded in {ms} ms.', { ms: Math.round(performance.now() - started) }) } }))
      } catch (err) {
        setTried((x) => ({ ...x, tiles: { ok: false, line: t('Saved, but it did not work: {error}', { error: messageOf(err) }), name: 'OpenFreeMap', putBack: () => chooseTiles('default') } }))
      }
    } finally { setBusy(null) }
  }
  const trySearch = async () => {
    setBusy('search')
    try {
      const next = search === 'geoapify'
        ? { enabled, geocoder: 'geoapify' as const, ...(key.trim() ? { geocoder_key: key.trim() } : {}) }
        : { enabled, geocoder: 'photon' as const, geocoder_url: geocoder.trim() === s.defaults.geocoder_url ? '' : geocoder.trim() }
      if (!(await save(next))) return
      try {
        const { results } = await api.mapSearch('Roma', currentLanguage())
        if (results[0]) setFound(results[0])
        setTried((x) => ({ ...x, search: { ok: true, line: results.length > 0 ? t('Saved. The search works.') : t('Saved, but the search found nothing.') } }))
      } catch (err) {
        setTried((x) => ({ ...x, search: { ok: false, line: t('Saved, but it did not work: {error}', { error: messageOf(err) }), name: 'Photon', putBack: () => chooseSearch('photon') } }))
      }
    } finally { setBusy(null) }
  }
  const missingKey = search === 'geoapify' && !key.trim() && !s.geocoder_key_set
  return (
    <div className="space-y-8" data-maps-server>
      <SettingsSection title={t('Maps')} id="maps">
        <SettingRow label={t('Show maps and address search')} htmlFor="maps-enabled" status={locked('enabled') ? byVariable('OPENTODO_MAPS') : undefined}
          control={<Switch id="maps-enabled" label={t('Show maps and address search')} hideLabel checked={enabled} disabled={locked('enabled')} onChange={(on) => act(save({ enabled: on }))} />} />
      </SettingsSection>
      {enabled && (
        <>
          <MapsPreview tiles={s.tiles_url} place={found} />
          <SettingsSection title={t('Map tiles')} id="maps-tiles">
            <div className="space-y-3 py-3.5">
              <RadioGroup label={t('Map tiles')} hideLabel value={tilesChoice} onChange={chooseTiles} disabled={locked('tiles_url')} dataKey="maps-tiles" options={[
                { value: 'default', label: 'OpenFreeMap', description: t('Free, no key') },
                { value: 'own', label: t('Your own map style'), description: locked('tiles_url') ? byVariable('OPENTODO_MAPS_TILES_URL') : t('A style address you host') },
              ]} />
              {tilesChoice === 'own' && !locked('tiles_url') && (
                <TryRow label={t('Map tiles')} value={tiles} onValue={setTiles} placeholder={s.defaults.tiles_url} busy={busy === 'tiles'} disabled={!tiles.trim()} onTry={() => void tryTiles()} testId="maps-tiles" />
              )}
              {tilesChoice === 'own' && tried.tiles && <TriedLine tried={tried.tiles} />}
            </div>
          </SettingsSection>
          <SettingsSection title={t('Address search')} id="maps-search">
            <div className="space-y-3 py-3.5">
              <RadioGroup label={t('Address search')} hideLabel value={search} onChange={chooseSearch} disabled={locked('geocoder_url')} dataKey="maps-search" options={[
                { value: 'photon', label: 'Photon', description: t('Free, no key') },
                { value: 'photon-own', label: t('Photon server'), description: locked('geocoder_url') ? byVariable('OPENTODO_MAPS_GEOCODER_URL') : t('An address you host') },
                { value: 'geoapify', label: t('Geoapify (your API key)'), description: s.geocoder_key_set ? t('A key is saved. Type a new one to replace it.') : undefined },
              ]} />
              {search === 'photon-own' && (
                <TryRow label={t('Photon server')} value={geocoder} onValue={setGeocoder} placeholder={s.defaults.geocoder_url} busy={busy === 'search'} disabled={!geocoder.trim()} onTry={() => void trySearch()} testId="maps-geocoder" />
              )}
              {search === 'geoapify' && (
                <>
                  <TryRow label={t('API key')} secret value={key} onValue={setKey} placeholder={s.geocoder_key_set ? '••••••••••••' : undefined} busy={busy === 'search'} disabled={missingKey} onTry={() => void trySearch()} testId="maps-geocoder-key" />
                  <div className="flex flex-wrap gap-3 text-meta">
                    {!s.geocoder_key_set && <a href="https://myprojects.geoapify.com/" target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">{t('Get a key at geoapify.com')}</a>}
                    {s.geocoder_key_set && <button type="button" className="text-accent hover:underline" onClick={() => act(save({ enabled, geocoder: 'photon', geocoder_key: '' }))}>{t('Remove the key')}</button>}
                  </div>
                </>
              )}
              {search !== 'photon' && tried.search && <TriedLine tried={tried.search} />}
            </div>
          </SettingsSection>
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  )
}

/**
 * The map preview (settings-see-and-try D3): the sample place, or the first place a Test
 * search found, on the map style in effect, drawn by the app's own map and loaded again
 * when the style changes. A picture of the choices, so hidden from assistive technology;
 * nothing shows where the browser cannot draw a map.
 */
function MapsPreview({ tiles, place }: { tiles: string; place: MapResult }) {
  return (
    <div aria-hidden="true" inert className="empty:hidden" data-settings-preview="maps">
      <LocationMap key={tiles} label={t('Map')} className="h-40 w-full overflow-hidden rounded-control border border-default"
        points={[{ lat: place.lat, lon: place.lon, label: place.name }]} />
    </div>
  )
}

/** The owner's own address or key, and Test (settings-see-and-try D6): no Save of its own. */
function TryRow({ label, value, onValue, placeholder, secret, busy, disabled, onTry, testId }: {
  label: string; value: string; onValue: (v: string) => void; placeholder?: string; secret?: boolean; busy: boolean; disabled: boolean; onTry: () => void; testId: string
}) {
  return (
    <div className="flex gap-2">
      <Input aria-label={label} className="min-w-0 flex-1" value={value} placeholder={placeholder} onChange={(e) => onValue(e.target.value)}
        {...(secret ? { type: 'password', autoComplete: 'off', spellCheck: false } : {})} data-maps-field={testId}
        onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter' && !disabled && !busy) onTry() }} />
      <Button variant="secondary" disabled={disabled || busy} onClick={onTry} data-maps-try={testId}>{t('Test')}</Button>
    </div>
  )
}

function TriedLine({ tried }: { tried: Tried }) {
  return (
    <p role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-meta ${tried.ok ? 'text-accent' : 'text-danger'}`} data-maps-tried={tried.ok ? 'ok' : 'failed'}>
      <Icon name={tried.ok ? 'check' : 'circle-alert'} size="sm" />{tried.line}
      {!tried.ok && <button type="button" className="text-accent underline" onClick={tried.putBack}>{t('Put back {name}', { name: tried.name })}</button>}
    </p>
  )
}

/** Settings → General → Maps: this user's switch, synced to every device. */
export function MapsUserSection() {
  const on = useMapsPref()
  // Nothing to switch while the current workspace has Locations off (workspace-feature-switches D3).
  const allowed = useFeature('locations')
  if (!allowed) return null
  return (
    <SettingsSection {...cardCopy('maps-user')} id="maps">
      <div className="py-3.5">
        <Switch label={t('Show maps and address search')} checked={on} onChange={(on) => act(setMapsPref(on))} />
      </div>
      <OpenInMapsChoice />
    </SettingsSection>
  )
}

/** Provider names, the same in every language. */
const MAPS_NAMES: Record<Exclude<MapsApp, 'auto' | 'custom'>, string> = { osm: 'OpenStreetMap', google: 'Google Maps', apple: 'Apple Maps' }
const TEMPLATE_EXAMPLE = 'https://maps.example.com/?q={lat},{lon}'

/** Where "Open in maps" goes on this device (open-in-maps-choice, #3553). */
function OpenInMapsChoice() {
  const choice = useMapsChoice()
  const [draft, setDraft] = useState(choice.template)
  useEffect(() => setDraft(choice.template), [choice.template])
  const invalid = choice.app === 'custom' && draft.trim() !== '' && !validMapsTemplate(draft)
  // A usable link applies as it is typed; an unusable one stays a draft, and the link keeps the last usable one.
  const edit = (next: string) => {
    setDraft(next)
    if (next.trim() === '' || validMapsTemplate(next)) setMapsChoice({ ...choice, template: next.trim() })
  }
  return (
    <div className="space-y-3 py-3.5">
      <Field label={t('Open in maps')}>
        <Select value={choice.app} onChange={(e) => setMapsChoice({ ...choice, app: e.target.value as MapsApp })} data-maps-app>
          <option value="auto">{t('Automatic')}</option>
          {(Object.keys(MAPS_NAMES) as (keyof typeof MAPS_NAMES)[]).map((k) => <option key={k} value={k}>{MAPS_NAMES[k]}</option>)}
          <option value="custom">{t('Custom')}</option>
        </Select>
      </Field>
      {choice.app === 'custom' && (
        <Field label={t('Link')} error={invalid ? t('Use an https link with {lat} and {lon}.', { lat: '{lat}', lon: '{lon}' }) : undefined}>
          <Input type="url" inputMode="url" value={draft} spellCheck={false} autoComplete="off" placeholder={TEMPLATE_EXAMPLE}
            onChange={(e) => edit(e.target.value)} data-maps-template />
        </Field>
      )}
    </div>
  )
}
