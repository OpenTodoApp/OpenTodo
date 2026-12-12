// The recording sheet (OpenSpec change voice-notes, D1, D2): the timer, a level
// meter, Pause, Done and Discard. Done writes the note and its file in one batch;
// the toast offers Open. Lazy chunk, hosted beside the note composer.
import { useEffect, useRef, useState } from 'react'
import { AttachmentError, commitFiles, noteParent, planFiles } from '../../lib/attachments'
import { t } from '../../lib/i18n'
import { planNote } from '../../lib/noteOps'
import { mutateMany } from '../../lib/ops'
import { navigate } from '../router'
import { loadQuickAddSettings, resolveLanguages } from '../../lib/nlp'
import { preferredLanguages } from '../../lib/i18n'
import { createParagraphs, titleFrom } from '../../lib/voice/liveText'
import { startLongRecognition } from '../../lib/voice/ramble'
import type { RecognitionSession } from '../../lib/voice/recognition'
import { MAX_RECORDING_MS, recordingFile, startRecorder, type RecorderError, type RecorderHandle, type VoiceRecording } from '../../lib/voice/recorder'
import { loadVoiceSettings, recognitionLanguage, recognitionTag } from '../../lib/voice/settings'
import { isSupported } from '../../lib/voice/support'
import { Button, Dialog } from '../../ui'
import { composing } from '../../lib/composeKey'
import { reportActionError } from '../actionError'
import { showBulkToast } from '../bulk/toastStore'
import { clock } from '../VoicePlayer'
import { closeVoiceNote, voiceTarget } from './voiceNote'
import { clearDraft, keepPiece, readDraft, type VoiceDraft } from '../../lib/voice/draft'
import { formatInstant } from '../../lib/dates'

/** Past this, Discard asks first. */
const ASK_AFTER_MS = 10_000

/** Writes the note, its recording and the words heard (live-text) in one batch (D2); resolves to the note's id. */
export async function saveVoiceNote(rec: VoiceRecording, paragraphs: readonly string[] = []): Promise<string> {
  const note = await planNote({ title: titleFrom(paragraphs.join(' ')) || t('Voice note') })
  const planned = await planFiles(noteParent(note.entityId), [recordingFile(rec.blob, t('Voice note'))])
  note.patch.description = [`![${t('Voice note')}](attachment:${planned[0].blob.id})`, ...paragraphs].join('\n\n')
  await commitFiles(planned, [note], mutateMany)
  return note.entityId
}

/** Whether the words are written down while recording: dictation on, with this browser's recogniser (live-text D1). */
export function liveTextOn(): boolean {
  const v = loadVoiceSettings()
  return v.enabled && v.recognizer === 'browser' && isSupported()
}

const recognitionLang = () => recognitionTag(recognitionLanguage(loadVoiceSettings(), resolveLanguages(loadQuickAddSettings(), preferredLanguages())), preferredLanguages())

/** Waits this long, at most, for the last words after Done. */
const LAST_WORDS_MS = 1500

const ERRORS: Record<RecorderError, () => string> = {
  denied: () => t('The microphone is not allowed for this site. Allow it in the browser’s site settings, then try again.'),
  'no-microphone': () => t('No microphone was found.'),
  unavailable: () => t('This browser cannot record here.'),
}

/** Saves a recovered recording as a voice note (capture D3) and says so. */
async function saveRecovered(d: VoiceDraft): Promise<void> {
  const id = await saveVoiceNote({ blob: d.blob, ms: d.ms })
  await clearDraft()
  showBulkToast(t('Voice note saved'), null, { action: { label: t('Open'), run: () => navigate({ view: 'notes', id }) } })
}

export default function VoiceNoteDialog() {
  const target = useRef(voiceTarget())
  const handle = useRef<RecorderHandle | null>(null)
  const [recovered, setRecovered] = useState<VoiceDraft | null>(null)
  const [state, setState] = useState<'starting' | 'recording' | 'paused' | 'saving'>('starting')
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [ms, setMs] = useState(0)
  const [level, setLevel] = useState(0)
  const kept = useRef<VoiceRecording | null>(null)
  const live = useRef<{ session: RecognitionSession; ended: Promise<void> } | null>(null)
  const para = useRef(createParagraphs())
  const [words, setWords] = useState<string[]>([])
  const [interim, setInterim] = useState('')

  const listen = () => {
    const h = handle.current
    if (!h || !liveTextOn()) return
    let done = () => undefined as void
    const ended = new Promise<void>((r) => { done = r })
    const session = startLongRecognition({
      lang: recognitionLang(),
      onResult: ({ final, interim: now }) => {
        para.current.push(final, h.elapsed())
        setWords(para.current.paragraphs())
        setInterim(now)
      },
      // The recording goes on without words; the transcript release can fill them in later.
      onError: () => undefined,
      onEnd: () => { setInterim(''); done() },
    })
    live.current = { session, ended }
  }
  const quiet = async (wait: boolean) => {
    const l = live.current
    live.current = null
    if (!l) return
    l.session.stop()
    if (wait) await Promise.race([l.ended, new Promise((r) => setTimeout(r, LAST_WORDS_MS))])
  }

  const finish = async () => {
    const h = handle.current
    if (!h && !kept.current) return
    setState('saving')
    try {
      const rec = kept.current ?? (await h!.stop())
      kept.current = rec
      await quiet(true)
      if (!rec) { void clearDraft(); closeVoiceNote(); return }
      const insert = target.current?.insert
      if (insert) {
        await insert(rec, para.current.paragraphs())
        kept.current = null
        void clearDraft()
        closeVoiceNote()
        return
      }
      const id = await saveVoiceNote(rec, para.current.paragraphs())
      kept.current = null
      void clearDraft()
      closeVoiceNote()
      showBulkToast(t('Voice note saved'), null, { action: { label: t('Open'), run: () => navigate({ view: 'notes', id }) } })
    } catch (err) {
      // Too large or over the quota: the recording stays here, so it can be discarded.
      if (err instanceof AttachmentError) setError(err.message)
      else reportActionError(err)
      setState('paused')
    }
  }
  const finishRef = useRef(finish)
  finishRef.current = finish

  // Each second's piece is kept on the device until Done or Discard (capture D3).
  const begin = () => {
    const at = Date.now()
    const h = startRecorder({
      onStart: () => { setState('recording'); listen() },
      onError: (e) => setError(ERRORS[e]()),
      onAutoStop: () => void finishRef.current(),
      onPiece: (piece, type, recorded) => { void keepPiece(piece, type, recorded, at) },
    })
    handle.current = h
  }
  const beginRef = useRef(begin)
  beginRef.current = begin

  useEffect(() => {
    let live = true
    // A recording the app lost (closed tab, crash) is offered before a new one starts.
    void readDraft().then((d) => {
      if (!live) return
      if (d) setRecovered(d)
      else beginRef.current()
    })
    // Ten times a second: enough for the timer and the meter, and idle while paused.
    const timer = setInterval(() => {
      const h = handle.current
      if (h?.state() !== 'recording') return
      setMs(h.elapsed())
      setLevel(h.level())
    }, 100)
    return () => {
      live = false
      clearInterval(timer)
      void quiet(false)
      const h = handle.current
      if (h && h.state() !== 'stopped') h.cancel()
    }
  }, [])

  const settle = async (save: boolean) => {
    const d = recovered
    setRecovered(null)
    try {
      if (save && d) await saveRecovered(d)
      else await clearDraft()
    } catch (err) {
      reportActionError(err)
    }
    begin()
  }

  const discard = () => {
    void quiet(false)
    handle.current?.cancel()
    kept.current = null
    if (!recovered) void clearDraft()
    closeVoiceNote()
  }
  const escape = () => {
    if (error || ms < ASK_AFTER_MS || asking) discard()
    else setAsking(true)
  }
  const pause = () => {
    const h = handle.current
    if (!h) return
    if (h.state() === 'recording') { h.pause(); setState('paused'); void quiet(false) } else if (h.state() === 'paused') { h.resume(); setState('recording'); para.current.newSession(); listen() }
  }

  const recording = state === 'recording' || state === 'paused'
  return (
    <Dialog title={target.current?.insert ? t('Record') : t('New voice note')} onClose={escape} onEscape={escape} dismissable={false} size="sm" placement="sheet" testId="voice-note-dialog">
      <div className="flex flex-col items-center gap-4 py-2" data-voice-state={state}
        onKeyDown={(e) => {
          if (composing(e) || e.key !== 'Enter' || !recording || asking) return
          if ((e.target as HTMLElement).closest('button')) return
          e.preventDefault()
          void finish()
        }}>
        {recovered && (
          <div className="flex flex-col items-center gap-3 text-center" data-voice-recovered>
            <p className="text-body">{t('A recording from {time} was not saved ({length}).', { time: formatInstant(recovered.at, 'datetime'), length: clock(recovered.ms / 1000) })}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="ghost" onClick={() => void settle(false)} data-voice-recovered-discard>{t('Discard it')}</Button>
              <Button variant="primary" onClick={() => void settle(true)} data-autofocus data-voice-recovered-save>{t('Save it')}</Button>
            </div>
          </div>
        )}
        {!recovered && <>
        <p className="text-display font-semibold tabular-nums text-strong" role="timer" aria-live="off" data-voice-timer>{clock(ms / 1000)}</p>
        <div className="voice-meter" aria-hidden data-voice-meter>
          <span className="voice-meter__level" style={{ transform: `scaleX(${state === 'recording' ? Math.max(0.02, level) : 0.02})` }} />
        </div>
        <p className="min-h-5 text-meta text-muted" aria-live="polite" data-voice-status>
          {error ?? (state === 'starting' ? t('Waiting for the microphone…') : state === 'paused' ? t('Paused') : state === 'saving' ? t('Saving…')
            : ms > MAX_RECORDING_MS - 60_000 ? t('The recording stops at 60 minutes.') : '')}
        </p>
        {(words.length > 0 || interim) && (
          <div className="voice-words user-text" role="log" aria-label={t('What was heard')} tabIndex={0} data-voice-words>
            {words.map((p, i) => <p key={i}>{p}{i === words.length - 1 && interim ? ' ' : ''}{i === words.length - 1 && interim && <span className="text-muted">{interim}</span>}</p>)}
            {!words.length && <p className="text-muted">{interim}</p>}
          </div>
        )}
        {asking ? (
          <div className="flex flex-wrap justify-center gap-2" data-voice-ask>
            <span className="w-full text-center text-body">{t('Discard this recording?')}</span>
            <Button variant="secondary" onClick={() => setAsking(false)} autoFocus>{t('Keep recording')}</Button>
            <Button variant="danger" onClick={discard} data-voice-discard-confirm>{t('Discard')}</Button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {error && !kept.current ? (
              <Button variant="secondary" onClick={discard} autoFocus>{t('Close')}</Button>
            ) : (
              <>
                <Button variant="ghost" onClick={escape} data-voice-discard>{t('Discard')}</Button>
                {!kept.current && <Button variant="secondary" icon={state === 'paused' ? 'mic' : 'pause'} onClick={pause} disabled={!recording} data-voice-pause>{state === 'paused' ? t('Resume') : t('Pause')}</Button>}
                <Button variant="primary" onClick={() => void finish()} busy={state === 'saving'} data-autofocus data-voice-done>{t('Done')}</Button>
              </>
            )}
          </div>
        )}
        </>}
      </div>
    </Dialog>
  )
}
