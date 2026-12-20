// Map settings (OpenSpec change task-locations, "Map switches"): the owner's
// server-wide switch and providers in Settings → Server, read-only where an
// OPENTODO_MAPS* variable sets them, and each user's own switch in Settings →
// General (synced as user_prefs.maps).
import { useEffect, useState } from 'react'
import { api, isNetworkError, type MapsSetting } from '../../lib/api'
import { useFeature } from '../../lib/features'
import { refreshMapsAvailable, setMapsPref, useMapsPref } from '../../lib/locations'
import { cardCopy } from '../../lib/settingsCopy'
import { Button, Field, Input, Notice, Select, SettingsSection, Switch } from '../../ui'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { messageOf } from '../../lib/errorText'

/** Settings → Server → Maps (owner only). */
export function MapsServerPanel() {
  const [s, setS] = useState<MapsSetting | null>(null)
  const [tiles, setTiles] = useState('')
  const [geocoder, setGeocoder] = useState('')
  // Address search (address-search-key): Photon, free and keyless, or Geoapify with
  // the owner's key, which is written once and never shown again.
  const [service, setService] = useState<'photon' | 'geoapify'>('photon')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const show = (v: MapsSetting) => {
    setS(v)
    setTiles(v.tiles_url)
    setGeocoder(v.geocoder_url)
    setService(v.geocoder === 'geoapify' ? 'geoapify' : 'photon')
    setKey('')
  }
  useEffect(() => {
    api.getMapsSetting().then(show, (err) => setError(isNetworkError(err) ? t('Connect to change the map settings.') : messageOf(err)))
  }, [])
  const save = async (next: Parameters<typeof api.putMapsSetting>[0]) => {
    setError('')
    try {
      show(await api.putMapsSetting(next))
      await refreshMapsAvailable()
    } catch (err) {
      setError(messageOf(err))
    }
  }
  const locked = (f: string) => !!s?.locked.includes(f)
  const byVariable = (name: string) => t('Set by {variable}', { variable: name })
  const current = s ? (s.geocoder === 'geoapify' ? 'geoapify' : 'photon') : 'photon'
  const changed = !!s && (tiles !== s.tiles_url || geocoder !== s.geocoder_url || service !== current || key.trim() !== '')
  // Geoapify needs a key: one typed now or one already stored.
  const missingKey = service === 'geoapify' && !key.trim() && !s?.geocoder_key_set
  return (
    <SettingsSection {...cardCopy('maps-server')} id="maps">
      {s && (
        <div className="space-y-4 py-3.5" data-maps-server>
          <Switch label={t('Show maps and address search')} checked={s.enabled} disabled={locked('enabled')}
            description={locked('enabled') ? byVariable('OPENTODO_MAPS') : undefined}
            onChange={(on) => act(save({ enabled: on }))} />
          <Field label={t('Map tiles')} description={locked('tiles_url') ? byVariable('OPENTODO_MAPS_TILES_URL') : t('A map style URL; OpenFreeMap by default.')}>
            <Input value={tiles} disabled={locked('tiles_url')} onChange={(e) => setTiles(e.target.value)} placeholder={s.defaults.tiles_url} />
          </Field>
          <Field label={t('Address search')}>
            <Select value={service} onChange={(e) => setService(e.target.value === 'geoapify' ? 'geoapify' : 'photon')} data-geocoder-choice>
              <option value="photon">{t('Photon (free)')}</option>
              <option value="geoapify">{t('Geoapify (your API key)')}</option>
            </Select>
          </Field>
          {service === 'photon' ? (
            <Field label={t('Photon server')} description={locked('geocoder_url') ? byVariable('OPENTODO_MAPS_GEOCODER_URL') : t('A Photon server; the public Photon by default.')}>
              <Input value={geocoder} disabled={locked('geocoder_url')} onChange={(e) => setGeocoder(e.target.value)} placeholder={s.defaults.geocoder_url} />
            </Field>
          ) : (
            <Field label={t('API key')}
              description={s.geocoder_key_set ? t('A key is saved. Type a new one to replace it.') : <a href="https://myprojects.geoapify.com/" target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">{t('Get a key at geoapify.com')}</a>}>
              <Input type="password" value={key} autoComplete="off" spellCheck={false} onChange={(e) => setKey(e.target.value)} data-geocoder-key
                placeholder={s.geocoder_key_set ? '••••••••••••' : undefined} />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={!changed || missingKey}
              onClick={() => save({
                enabled: s.enabled, geocoder: service,
                ...(locked('tiles_url') ? {} : { tiles_url: tiles.trim() === s.defaults.tiles_url ? '' : tiles }),
                ...(locked('geocoder_url') ? {} : { geocoder_url: geocoder.trim() === s.defaults.geocoder_url ? '' : geocoder }),
                ...(service === 'geoapify' && key.trim() ? { geocoder_key: key.trim() } : {}),
              })}>
              {t('Save providers')}
            </Button>
            {service === 'geoapify' && s.geocoder_key_set && (
              <Button size="sm" variant="ghost" onClick={() => save({ enabled: s.enabled, geocoder: 'photon', geocoder_key: '' })}>{t('Remove the key')}</Button>
            )}
          </div>
        </div>
      )}
      {error && <div className="mt-3"><Notice tone="danger">{error}</Notice></div>}
    </SettingsSection>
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
    </SettingsSection>
  )
}
