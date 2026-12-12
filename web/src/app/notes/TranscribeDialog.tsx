// Writing down a saved recording (OpenSpec change voice-notes-transcribe, D4):
// the sheet names where the audio goes and asks first, shows progress piece by
// piece, then shows the words and adds them below the recording. Lazy chunk,
// opened from the recording's player in an editable note.
import { useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { loadQuickAddSettings, resolveLanguages } from '../../lib/nlp'
import { preferredLanguages } from '../../lib/i18n'
import { loadVoiceSettings, recognitionLanguage } from '../../lib/voice/settings'
import { speechServiceNow } from '../../lib/voice/speechService'
import { transcribeRecording, type Via } from '../../lib/voice/transcribeFile'
import { Button, Dialog, ErrorText, RadioGroup } from '../../ui'
import { act, actionErrorMessage } from '../actionError'
import { parentNote } from '../../lib/attachments'
import { db } from '../../lib/db'
import { mutate } from '../../lib/ops'
import { titleFrom } from '../../lib/voice/liveText'

const PROVIDER: Record<string, string> = { openai: 'OpenAI', gemini: 'Gemini' }

/** The ways this user can have a recording written down, own key first. */
export function transcribeRoutes(): Via[] {
  const s = speechServiceNow()
  return [...(s.own ? ['own' as const] : []), ...(s.connected ? ['server' as const] : [])]
}

function destination(via: Via): string {
  const s = speechServiceNow()
  return via === 'own'
    ? t('The recording goes to {provider} with your own key.', { provider: PROVIDER[s.own ?? ''] ?? s.own ?? '' })
    : t('The recording goes to {host}, the speech service of this server.', { host: s.host ?? '' })
}

/** A voice note still called "Voice note" takes its title from the words, as live text does (D3). */
export async function nameAfterWords(noteId: string, paragraphs: readonly string[]): Promise<void> {
  const note = await db.notes.get(noteId)
  const title = titleFrom(paragraphs.join(' '))
  if (note && !note.deleted_at && note.title === t('Voice note') && title) await mutate('note', noteId, { title })
}

type Phase = { kind: 'ask' } | { kind: 'working'; done: number; total: number } | { kind: 'done'; paragraphs: string[] } | { kind: 'failed'; message: string }

export default function TranscribeDialog({ src, parent, onAdd, onClose }: { src: string; /** The recording's attachment parent; a note's is named after the words. */ parent: string | null; onAdd: (paragraphs: string[]) => void; onClose: () => void }) {
  const routes = transcribeRoutes()
  const [via, setVia] = useState<Via>(routes[0] ?? 'server')
  const [phase, setPhase] = useState<Phase>({ kind: 'ask' })
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const start = async () => {
    const ctl = new AbortController()
    abort.current = ctl
    setPhase({ kind: 'working', done: 0, total: 0 })
    try {
      const blob = await (await fetch(src)).blob()
      const language = recognitionLanguage(loadVoiceSettings(), resolveLanguages(loadQuickAddSettings(), preferredLanguages()))
      const paragraphs = await transcribeRecording(blob, { via, language, signal: ctl.signal, onProgress: (done, total) => { if (!ctl.signal.aborted) setPhase({ kind: 'working', done, total }) } })
      if (!ctl.signal.aborted) setPhase({ kind: 'done', paragraphs })
    } catch (err) {
      if (!ctl.signal.aborted) setPhase({ kind: 'failed', message: (err as Error)?.message === 'unsupported' ? t('This browser cannot read this recording.') : actionErrorMessage(err) })
    }
  }

  const status = phase.kind === 'working'
    ? (phase.total > 1 ? t('Writing down part {n} of {total}…', { n: Math.min(phase.done + 1, phase.total), total: phase.total }) : t('Writing down…'))
    : phase.kind === 'done' && phase.paragraphs.length === 0 ? t('No words were heard.') : ''

  return (
    <Dialog title={t('Transcribe')} onClose={onClose} size="sm" placement="sheet" testId="transcribe-dialog">
      <div className="flex flex-col gap-3" data-transcribe-phase={phase.kind}>
        {phase.kind === 'ask' && (
          <>
            {routes.length > 1 && (
              <RadioGroup variant="list" label={t('Transcribe with')} hideLabel name="transcribe-via" dataKey="transcribe-via" value={via} onChange={setVia}
                options={routes.map((r) => ({ value: r, label: r === 'own' ? t('Your {provider} key', { provider: PROVIDER[speechServiceNow().own ?? ''] ?? '' }) : t('This server\'s speech service') }))} />
            )}
            <p className="text-meta text-muted" data-transcribe-destination>{destination(via)}</p>
          </>
        )}
        {phase.kind === 'working' && (
          <progress className="w-full" max={Math.max(phase.total, 1)} value={phase.done} aria-label={t('Transcribe')} />
        )}
        {phase.kind === 'done' && phase.paragraphs.length > 0 && (
          <div className="voice-words" tabIndex={0} data-transcribe-words>
            {phase.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        )}
        {phase.kind === 'failed' && <ErrorText size="body">{phase.message}</ErrorText>}
        <p role="status" className="text-meta text-muted empty:hidden">{status}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} data-transcribe-cancel>{t('Cancel')}</Button>
          {(phase.kind === 'ask' || phase.kind === 'failed') && (
            <Button variant="primary" onClick={() => void start()} data-autofocus data-transcribe-start>{phase.kind === 'failed' ? t('Try again') : t('Transcribe')}</Button>
          )}
          {phase.kind === 'working' && <Button variant="primary" busy disabled>{t('Transcribe')}</Button>}
          {phase.kind === 'done' && phase.paragraphs.length > 0 && (
            <Button variant="primary" onClick={() => {
              const noteId = parent ? parentNote(parent) : null
              if (noteId) act(nameAfterWords(noteId, phase.paragraphs))
              onAdd(phase.paragraphs)
              onClose()
            }} data-autofocus data-transcribe-add>{t('Add to note')}</Button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
