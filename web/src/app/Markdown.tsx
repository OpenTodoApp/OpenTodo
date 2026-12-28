// The app's Markdown renderer: MarkdownView plus what only the device knows
// (OpenSpec editor-everywhere D5, D6, note-links D2, D4): images from the task's
// attachments, and links to tasks, notes and projects that read as the item's
// current title (a done task struck through), or as muted text when the item is
// missing, in the Trash or out of reach.
import { Suspense, type ReactNode } from 'react'
import { lazy } from '../lib/lazy'
import { isAudio } from '../lib/attachments'
import { useEmbeddedImage } from '../lib/embeds'
import { t } from '../lib/i18n'
import type { LinkKind } from '../lib/noteLinkGrammar'
import { linkedReferencesLoaded, loadLinkedReferences, type LinkedReferencesProps } from './linkedRefsChunk'
import { ImagePlaceholder, MarkdownView, type MarkdownEmbeds, type MarkdownProps } from './MarkdownView'

export type { MarkdownProps }

export function Markdown(props: MarkdownProps) {
  return <MarkdownView {...props} embeds={EMBEDS} />
}

// Internal links load with a small chunk of their own (note-links D2): the stored text shows until then.
const RefLinkLazy = lazy(() => import('./RefChip'))
function RefLink(props: { kind: LinkKind; id: string; children: ReactNode }) {
  return <Suspense fallback={props.children}><RefLinkLazy {...props} /></Suspense>
}

// Linked references (note-links D5) below a task's notes, at the end of a note and in a
// project's note area: the section and the link index are a chunk of their own. Once the
// chunk is in, the section renders without suspending (linkedRefsChunk.ts).
const LinkedReferences = lazy(() => loadLinkedReferences().then((c) => ({ default: c })))
export function LinkedRefs(props: LinkedReferencesProps) {
  const Loaded = linkedReferencesLoaded()
  return <Suspense fallback={null}>{Loaded ? <Loaded {...props} /> : <LinkedReferences {...props} />}</Suspense>
}

// A recording plays in place (voice-notes D3); the player is a chunk of its own.
const VoicePlayer = lazy(() => import('./VoicePlayer'))

/** An attachment of the task shown in place (an image, or a recording's player), or a placeholder naming its state. */
export function EmbeddedImage({ id, alt, taskId, altEditor, onTranscribe, onTidy }: { id: string; alt: string; taskId: string | null; /** The editor's field for the alternative text; a recording has none. */ altEditor?: ReactNode; /** A recording's Transcribe, in an editable note. */ onTranscribe?: (src: string) => void; /** A recording's Tidy, in an editable standalone note. */ onTidy?: () => void }) {
  const s = useEmbeddedImage(id, taskId)
  if (s.kind === 'ready' && isAudio(s.mime)) return <Suspense fallback={<div className="voice-player" data-voice-player />}><VoicePlayer src={s.src} name={alt} onTranscribe={onTranscribe && (() => onTranscribe(s.src))} onTidy={onTidy} /></Suspense>
  if (s.kind === 'ready') return <><img src={s.src} alt={alt} className="embedded-image h-auto max-w-full rounded-control" />{altEditor}</>
  const text = s.kind === 'removed' ? t('Removed image')
    : s.kind === 'locked' ? t('Encrypted image')
      : s.kind === 'uploading' ? t('{name}: uploading', { name: s.name })
        : s.kind === 'waiting' ? t('{name}: waiting to upload', { name: s.name }) : t('Loading image')
  return <><ImagePlaceholder text={text} alt={alt} state={s.kind} locked={s.kind === 'locked'} />{altEditor}</>
}

// Another note shown in place (note-embeds): a chunk of its own; the label shows until then.
const NoteEmbedLazy = lazy(() => import('./NoteEmbed'))
function NoteEmbed(props: { id: string; label: string }) {
  return <Suspense fallback={<p className="note-embed" data-note-embed={props.id}>{props.label}</p>}><NoteEmbedLazy {...props} /></Suspense>
}

const EMBEDS: MarkdownEmbeds = { Image: EmbeddedImage, RefLink, Note: NoteEmbed }
