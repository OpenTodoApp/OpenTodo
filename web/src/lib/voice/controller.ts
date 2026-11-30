// One voice session for a field (OpenSpec `voice-capture`): the microphone
// permission, the recogniser's start, its interim and final text, the failure
// messages, stop, and cleanup. Quick add's dictation and the assistant's ramble
// each supply a round that says what the text does. Framework-free and loaded
// with the voice engine chunk.
import { t } from '../i18n'
import { allowMicrophone, shell } from '../shell'
import type { RecognitionCallbacks, RecognitionSession, VoiceErrorKind } from './recognition'

export type VoiceStatus = 'idle' | 'starting' | 'listening'

export interface VoiceView {
  status: VoiceStatus
  /** Text for the polite live region ("Listening", "Stopped", or the message). */
  announcement: string
  /** Visible, non-blocking message after an error or a notice. */
  message: string | null
}

export interface VoiceError {
  kind: VoiceErrorKind
  raw: string
}

/** A recogniser; a long one also signals that the person is speaking. */
export type Recognizer = (opts: { lang?: string; onActivity?: () => void } & RecognitionCallbacks) => RecognitionSession

/** How to allow a refused microphone: the phone's settings in an app, the browser's site settings otherwise. */
export function microphoneBlocked(inApp: boolean): string {
  return inApp
    ? t('Microphone access is blocked. Allow the microphone for OpenTodo in the phone’s settings, then try again.')
    : t('Microphone access is blocked. Allow the microphone for this site in your browser’s site settings (usually the icon next to the address), then try again.')
}

export const MESSAGES = {
  get denied() { return microphoneBlocked(!!shell()) },
  get unavailable() { return t('Voice capture is unavailable right now. Typing works as usual.') },
  get noMicrophone() { return t('No microphone was found. Connect one, or keep typing.') },
  get service() { return t('The speech service did not answer. Try again, or keep typing.') },
  language: (name: string) => t('This browser cannot recognise {name}; listening in the browser’s default language instead.', { name }),
}

/** The message for a failed session; `no-speech` and `aborted` stop quietly. */
export function failureMessage(error: VoiceError): string | null {
  switch (error.kind) {
    case 'denied': return MESSAGES.denied
    case 'no-microphone': return MESSAGES.noMicrophone
    case 'service': return MESSAGES.service
    case 'unavailable':
    case 'language': return MESSAGES.unavailable
    default: return null
  }
}

/** What one listening round does; the controller does the rest. */
export interface VoiceRound<V extends VoiceView> {
  /** Read when the recogniser starts. */
  readonly lang?: string
  /** Extra view fields while starting; the message is cleared unless given. */
  starting?: Partial<V>
  /** Once the microphone is allowed, before the recogniser starts; returns its cleanup. */
  listen?(): () => void
  onActivity?(): void
  onResult(r: { final: string; interim: string }): void
  /** The session is over (after any error): the message to show when nothing failed, or false when the round started another. */
  end(error: VoiceError | null): string | null | false
}

export interface VoiceScope<V extends VoiceView> {
  readonly view: V
  readonly disposed: boolean
  set(patch: Partial<V>): void
  /** Stop the recogniser; its end runs as usual. */
  stopSession(): void
  /** Start another round from `end`, with `retried` true. */
  retry(): void
}

export interface VoiceController {
  start(): void
  stop(): void
  toggle(): void
  dismissMessage(): void
  /** Idle once disposed. */
  readonly status: VoiceStatus
  dispose(): void
}

export function createVoiceController<V extends VoiceView>(opts: {
  view: V
  update: (view: V) => void
  recognize: Recognizer
  round: (scope: VoiceScope<V>, retried: boolean) => VoiceRound<V>
  allow?: () => Promise<boolean>
  failure?: (error: VoiceError) => string | null
}): VoiceController {
  let view = opts.view
  let session: RecognitionSession | null = null
  let disposed = false
  let round = 0
  const set = (patch: Partial<V> | Partial<VoiceView>) => {
    view = { ...view, ...patch }
    if (!disposed) opts.update(view)
  }
  const scope: VoiceScope<V> = {
    get view() { return view },
    get disposed() { return disposed },
    set,
    stopSession: () => session?.stop(),
    retry: () => begin(true),
  }

  function begin(retried: boolean) {
    const mine = ++round
    const r = opts.round(scope, retried)
    let error: VoiceError | null = null
    let ended = false
    set({ status: 'starting', message: null, announcement: '', ...r.starting })
    // The shell asks the phone before the page records, so the first tap shows Android's
    // prompt rather than a refusal about a browser address bar the app does not have.
    void (opts.allow ?? allowMicrophone)().then((ok) => {
      if (disposed || mine !== round) return
      if (!ok) return set({ status: 'idle', message: MESSAGES.denied, announcement: MESSAGES.denied })
      const cleanup = r.listen?.()
      const s = opts.recognize({
        lang: r.lang,
        onActivity: r.onActivity,
        onStart: () => set({ status: 'listening', announcement: 'Listening' }),
        onResult: (res) => {
          r.onResult(res)
          if (view.status !== 'listening') set({ status: 'listening', announcement: 'Listening' })
        },
        onError: (kind, raw) => { error ??= { kind, raw } },
        onEnd: () => {
          ended = true
          session = null
          cleanup?.()
          const quiet = r.end(error)
          if (quiet === false) return
          const failure = error && (opts.failure ?? failureMessage)(error)
          set({ status: 'idle', message: failure ?? quiet, announcement: failure ?? 'Stopped' })
        },
      })
      // A recogniser that could not start has already ended.
      if (!ended) session = s
    })
  }

  function stop() {
    round++
    if (session) session.stop()
    else if (view.status === 'starting') set({ status: 'idle', announcement: 'Stopped' })
  }

  return {
    start() { if (!session && !disposed && view.status !== 'starting') begin(false) },
    stop,
    toggle() { if (session || view.status === 'starting') stop(); else if (!disposed) begin(false) },
    dismissMessage() { set({ message: null }) },
    get status() { return disposed ? 'idle' : view.status },
    dispose() {
      disposed = true
      session?.stop()
      session = null
    },
  }
}
