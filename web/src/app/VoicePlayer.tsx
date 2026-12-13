// A recording in a note (OpenSpec change voice-notes, design D3): Play/Pause,
// the waveform as a slider, the time and the speed. The waveform and the
// duration come from decoding the file on the device once (MediaRecorder's WebM
// carries no duration); a file the browser cannot decode still plays without
// bars. Lazy chunk: the entry bundle only knows the embed.
import { tidyOffered } from './notes/noteAssistant'
import { embeddedBlob } from '../lib/embeds'
import { useSpeechService } from '../lib/voice/speechService'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { readString, writeString } from '../lib/deviceStorage'
import { t } from '../lib/i18n'
import { resettable } from '../lib/moduleState'
import { IconButton } from '../ui'

/** Bars in the waveform. */
export const BARS = 64
const SPEEDS = [1, 1.5, 2] as const
const SPEED_KEY = 'opentodo.voice.speed'
const STEP_S = 5

interface Decoded { duration: number; peaks: number[] }
const decoded = new Map<string, Promise<Decoded | null>>()
resettable('voicePlayer.decoded', () => decoded.clear())

/** The loudest sample of each of `bars` equal slices, scaled so the loudest bar is 1. */
export function peaksOf(samples: Float32Array, bars = BARS): number[] {
  const size = Math.max(1, Math.floor(samples.length / bars))
  const out: number[] = []
  for (let b = 0; b < bars; b++) {
    let max = 0
    const end = Math.min(samples.length, (b + 1) * size)
    for (let i = b * size; i < end; i++) max = Math.max(max, Math.abs(samples[i]))
    out.push(max)
  }
  const top = Math.max(...out, 0.0001)
  return out.map((v) => v / top)
}

function decode(src: string): Promise<Decoded | null> {
  let p = decoded.get(src)
  if (!p) {
    p = (async () => {
      const Ctx = (globalThis as { AudioContext?: new () => AudioContext }).AudioContext
      if (!Ctx) return null
      const data = await (await embeddedBlob(src)).arrayBuffer()
      const ctx = new Ctx()
      try {
        const buf = await ctx.decodeAudioData(data)
        return { duration: buf.duration, peaks: peaksOf(buf.getChannelData(0)) }
      } finally {
        void ctx.close().catch(() => undefined)
      }
    })().catch(() => null)
    decoded.set(src, p)
  }
  return p
}

/** `m:ss`, or `h:mm:ss` from an hour. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

const readSpeed = (): number => {
  const v = Number(readString(SPEED_KEY))
  return (SPEEDS as readonly number[]).includes(v) ? v : 1
}

export default function VoicePlayer({ src, name, onTranscribe, onTidy }: { src: string; name: string; /** Offered in an editable note; shown when the recording can be written down (voice-notes-transcribe). */ onTranscribe?: () => void; /** Tidy the words with the assistant, in an editable note (voice-notes-tidy). */ onTidy?: () => void }) {
  // Whether it can be written down comes from /me, asked once per page load and only where Transcribe may show.
  const speech = useSpeechService(!!onTranscribe)
  const audio = useRef<HTMLAudioElement>(null)
  const [info, setInfo] = useState<Decoded | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [elementDuration, setElementDuration] = useState(0)
  const [speed, setSpeed] = useState(readSpeed)
  const [failed, setFailed] = useState(false)
  const duration = info?.duration || elementDuration

  useEffect(() => {
    let live = true
    void decode(src).then((d) => { if (live) setInfo(d) })
    return () => { live = false }
  }, [src])

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed
  }, [speed])

  // The position moves smoothly while playing; timeupdate alone ticks four times a second.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const tick = () => {
      if (audio.current) setPos(audio.current.currentTime)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const seek = (s: number) => {
    const el = audio.current
    const to = Math.min(Math.max(0, s), duration || 0)
    if (el) el.currentTime = to
    setPos(to)
  }
  const toggle = () => {
    const el = audio.current
    if (!el) return
    if (el.paused) void el.play().catch(() => setFailed(true))
    else el.pause()
  }
  const cycle = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]
    setSpeed(next)
    writeString(SPEED_KEY, next === 1 ? null : String(next))
  }
  const atPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = document.documentElement.dir === 'rtl' ? r.right - e.clientX : e.clientX - r.left
    seek((x / Math.max(1, r.width)) * duration)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const rtl = document.documentElement.dir === 'rtl'
    const by: Record<string, number> = { ArrowRight: rtl ? -STEP_S : STEP_S, ArrowLeft: rtl ? STEP_S : -STEP_S, ArrowUp: STEP_S, ArrowDown: -STEP_S }
    if (e.key in by) seek(pos + by[e.key])
    else if (e.key === 'Home') seek(0)
    else if (e.key === 'End') seek(duration)
    else return
    e.preventDefault()
  }

  const done = duration ? pos / duration : 0
  const peaks = info?.peaks ?? null
  return (
    <div className="voice-player" data-voice-player>
      <audio ref={audio} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setPos(0) }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d)) setElementDuration(d)
          e.currentTarget.playbackRate = speed
        }}
        onTimeUpdate={(e) => { if (!playing) setPos(e.currentTarget.currentTime) }}
        onError={() => setFailed(true)} />
      <IconButton icon={playing ? 'pause' : 'play'} label={playing ? t('Pause') : t('Play')} tooltip={false} onClick={toggle} disabled={failed} data-voice-play />
      {failed ? (
        <span className="text-meta text-muted">{t('This browser cannot play this recording.')}</span>
      ) : (
        <>
          <div role="slider" tabIndex={0} aria-label={name || t('Voice note')} aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(pos)}
            aria-valuetext={t('{at} of {length}', { at: clock(pos), length: clock(duration) })}
            className="voice-wave" onKeyDown={onKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); atPointer(e) }}
            onPointerMove={(e) => { if (e.buttons) atPointer(e) }} data-drag-id="voice-wave" data-voice-wave>
            {(peaks ?? Array.from({ length: BARS }, () => 0)).map((p, i) => (
              <span key={i} className={i / BARS < done ? 'voice-wave__bar voice-wave__bar--played' : 'voice-wave__bar'} style={{ height: `${Math.max(12, Math.round(p * 100))}%` }} />
            ))}
          </div>
          <span className="shrink-0 text-meta tabular-nums text-muted" data-voice-time>{clock(pos)} / {clock(duration)}</span>
          <button type="button" className="voice-speed" onClick={cycle} aria-label={t('Playback speed {speed}×', { speed: String(speed) })} data-voice-speed>{speed}×</button>
          {onTranscribe && (speech.connected || !!speech.own) && <IconButton icon="captions" label={t('Transcribe')} onClick={onTranscribe} data-voice-transcribe />}
          {onTidy && tidyOffered() && <IconButton icon="sparkles" label={t('Tidy the words')} onClick={onTidy} data-voice-tidy />}
        </>
      )}
    </div>
  )
}
