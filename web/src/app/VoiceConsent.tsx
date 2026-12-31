// The statement shown before voice capture turns on or changes recogniser (OpenSpec
// `voice-capture`, "Privacy contract"): in Settings, and on the first press of quick add's
// microphone (spec "Opt-in per device"). Its own module, so quick add loads it only then.
import type { Recognizer } from '../lib/voice/settings'
import { Button, Dialog, DialogFooter } from '../ui'
import { t } from '../lib/i18n'

/** What the confirmation dialog is about: switching on, or changing the recogniser. */
export type Confirming = { recognizer: Recognizer; enable: boolean } | null

/** The privacy statement shown before voice capture can be switched on (spec "Privacy contract"). */
export function VoicePrivacyStatement() {
  return (
    <ul className="list-disc space-y-1 ps-5 text-body text-default">
      <li>{t('Speech is recognised by your browser, not by OpenTodo.')}</li>
      <li>{t('Depending on the browser, your audio may be sent to the browser vendor’s speech service (for example Google for Chrome, Apple for Safari) and handled under their privacy policy.')}</li>
      <li>{t('OpenTodo asks the browser to recognise speech on this device when it offers that choice.')}</li>
      <li>{t('Your OpenTodo server never receives audio or transcripts. Only the task you save with Enter is stored and synced, like a typed one.')}</li>
      <li>{t('The microphone is used only while you dictate; the browser asks for permission the first time.')}</li>
    </ul>
  )
}

/**
 * The statement for the server's speech service (settings-refresh D7): where the
 * phrase goes, named by the service's host, and that nothing is kept.
 */
export function ServerSpeechStatement({ host, encrypted }: { host: string; encrypted: boolean }) {
  return (
    <ul className="list-disc space-y-1 ps-5 text-body text-default" data-server-speech-statement>
      <li>{t('Each phrase is recorded in this browser while the microphone is on, then sent once to your OpenTodo server.')}</li>
      <li>{t('The server passes it to the speech service the owner connected, {host}, and returns the text.', { host })}</li>
      <li>{t('Neither the server nor the app keeps the audio or the text. Only the task you save with Enter is stored and synced.')}</li>
      {encrypted && <li>{t('Your account is end-to-end encrypted: while the request runs, the phrase and its text are readable by this server and the speech service.')}</li>}
    </ul>
  )
}

/** The consent asked before voice capture turns on or changes recogniser (the statement of who hears the audio). */
export function VoiceConsentDialog({ confirming, host, encrypted, onCancel, onConfirm }: {
  confirming: NonNullable<Confirming>
  host: string
  encrypted: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog title={confirming.enable ? t('Turn on voice capture?') : t('Change who recognises speech?')} onClose={onCancel} size="md" testId="voice-statement">
      {confirming.recognizer === 'server' ? <ServerSpeechStatement host={host} encrypted={encrypted} /> : <VoicePrivacyStatement />}
      <DialogFooter className="mt-4">
        <Button variant="ghost" onClick={onCancel}>{t('Cancel')}</Button>
        <Button variant="primary" data-autofocus data-voice-confirm onClick={onConfirm}>
          {confirming.enable ? t('Turn on') : t('Use it')}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

export default VoiceConsentDialog
