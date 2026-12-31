import { useEffect, useState } from 'react'
import { keysOf } from '../lib/shortcuts'
import { Kbd } from '../ui'
import { Select } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { Switch } from '../ui'
import { VOCABULARY_LANGUAGES, loadQuickAddSettings, resolveLanguages } from '../lib/nlp'
import { useEncryption } from '../lib/e2ee'
import { loadVoiceSettings, onVoiceSettingsChange, type Recognizer, saveVoiceSettings, type VoiceSettings } from '../lib/voice/settings'
import { canRecord, useSpeechService } from '../lib/voice/speechService'
import { isSupported } from '../lib/voice/support'
import { languageName } from '../locales'
import { t, preferredLanguages } from '../lib/i18n'
import { cardCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'
import { VoiceConsentDialog } from './VoiceConsent'
export { ServerSpeechStatement, VoiceConsentDialog, VoicePrivacyStatement } from './VoiceConsent'

/** What the confirmation dialog is about: switching on, or changing the recogniser. */
type Confirming = { recognizer: Recognizer; enable: boolean } | null

/** Settings section for voice capture; stored on this device only, never synced. */
export function VoiceSettingsSection() {
  const [s, setS] = useState<VoiceSettings>(loadVoiceSettings)
  const [confirming, setConfirming] = useState<Confirming>(null)
  useEffect(() => onVoiceSettingsChange(() => setS(loadVoiceSettings())), [])
  const service = useSpeechService()
  const encrypted = useEncryption().enabled
  const serverOffered = service.connected && canRecord()
  const browserOk = isSupported()
  // A server choice without a connected service falls back to the browser's.
  const recognizer: Recognizer = s.recognizer === 'server' && serverOffered ? 'server' : 'browser'
  const supported = browserOk || serverOffered
  const update = (next: VoiceSettings) => {
    setS(next)
    saveVoiceSettings(next)
  }
  const browser = preferredLanguages()
  const followed = resolveLanguages(loadQuickAddSettings(), browser)[0] ?? 'en'
  const firstChoice: Recognizer = browserOk ? recognizer : 'server'

  return (
    <SettingsSection {...cardCopy('voice-settings')}>
      <SettingRow label={rowCopy('voice-settings', 'dictate', { variant: 'supported' }).label} description={
        <span id="voice-settings-note">
          {supported
            ? <>{t.rich(SETTINGS_COPY['voice-settings'].rows.dictate.description.supported, { kbd: <Kbd hint k={keysOf('list.dictate')} /> })}</>
            : rowCopy('voice-settings', 'dictate', { variant: 'unsupported' }).description}
        </span>
      } control={
        <Switch checked={supported && s.enabled} disabled={!supported} label={t('Dictate tasks into quick add')} hideLabel
          onChange={(on) => (on ? setConfirming({ recognizer: firstChoice, enable: true }) : update({ ...s, enabled: false, decided: true }))} />
      } />
      {supported && s.enabled && serverOffered && (
        <SettingRow {...rowCopy('voice-settings', 'recognizer')} htmlFor="voice-recognizer" control={
          <Select id="voice-recognizer" className="sm:w-64" value={recognizer}
            onChange={(e) => setConfirming({ recognizer: e.target.value as Recognizer, enable: false })}>
            {browserOk && <option value="browser">{t('This browser')}</option>}
            <option value="server">{t('This server’s speech service ({host})', { host: service.host ?? '' })}</option>
          </Select>
        } />
      )}
      {supported && s.enabled && (
        <SettingRow {...rowCopy('voice-settings', 'lang')} htmlFor="voice-lang" control={
          <Select id="voice-lang" className="sm:w-56" value={s.lang ?? ''} onChange={(e) => update({ ...s, lang: e.target.value || null })}>
            <option value="">{t('Follow quick add ({language})', { language: languageName(followed) })}</option>
            {VOCABULARY_LANGUAGES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
          </Select>
        } />
      )}
      {confirming && (
        <VoiceConsentDialog confirming={confirming} host={service.host ?? ''} encrypted={encrypted} onCancel={() => setConfirming(null)}
          onConfirm={() => { update({ ...s, enabled: true, decided: true, recognizer: confirming.recognizer }); setConfirming(null) }} />
      )}
    </SettingsSection>
  )
}
