// Another note shown in place (OpenSpec change note-embeds, design D1, D2, D3):
// `![Title](?note=<id>)` alone on a line shows the note, `![Title#Heading](?note=<id>)`
// one of its sections, read live from the device's rows. A note that is missing, in
// the Trash or out of reach reads as its label in the muted tone, as a link does.
// Embeds inside an embed go one level deep, and a note never shows itself again.
// Lazy chunk: Markdown and the editor load it with the first embed.
import { createContext, useContext } from 'react'
import { t } from '../lib/i18n'
import { noteParent } from '../lib/attachments'
import { noteText } from '../lib/noteList'
import { noteTitle, readableNote, useLinkVersion } from '../lib/noteLinks'
import { embedPart, headingsOf, sectionOf } from '../lib/noteSection'
import { Icon, Menu, MenuItem } from '../ui'
import { Markdown } from './Markdown'
import { openRef } from './RefChip'

/** The notes this embed sits in, outermost first (the host note when the editor knows it). */
export const EmbedChain = createContext<readonly string[]>([])

/** How many embeds may sit inside one another. */
export const EMBED_DEPTH = 2

/**
 * `onSection`: the editor's choice of what to show (the whole note or one heading's
 * section); without it the embed only reads.
 */
export default function NoteEmbed({ id, label, section: chosen, onSection }: { id: string; label: string; section?: string; onSection?: (section: string) => void }) {
  useLinkVersion()
  const chain = useContext(EmbedChain)
  const note = readableNote(id)
  if (!note) return <p className="note-embed note-embed--gone" data-note-embed={id} data-embed-state="muted"><Icon name="notebook-pen" size="xs" />{label}</p>
  const title = noteTitle(note.title)
  const source = noteText(note)
  // The editor knows the section; rendered Markdown reads it from the label.
  const part = chosen === undefined ? embedPart(label, source) : partOf(source, chosen)
  // One line (note-block-refs D4) shows alone; a section's heading is already in the header.
  const line = part.section?.startsWith('^') ?? false
  const section = line ? null : part.section
  const text = section ? part.text.replace(/^[^\n]*\n?/, '') : part.text
  const open = () => openRef('note', id)
  // A note inside itself, or deeper than two embeds, is a link (D3).
  const nested = chain.includes(id) || chain.length >= EMBED_DEPTH
  return (
    <section className="note-embed" data-note-embed={id} data-embed-line={line || undefined} aria-label={section ? t('{note}, section {section}', { note: title, section }) : title}>
      <header className="note-embed__head">
        <a href={`?note=${id}`} className="note-ref" data-ref="note" data-ref-state="live"
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open() }}>
          <Icon name="notebook-pen" size="xs" />{title}
        </a>
        {section && <span className="flex min-w-0 items-center gap-1 text-faint" data-embed-section><Icon name="chevron-right" size="xs" /><span className="truncate">{section}</span></span>}
        {onSection && <SectionMenu headings={headingsOf(source).map((h) => h.text)} section={line ? '' : section} onSection={onSection} />}
      </header>
      {nested
        ? null
        : text.trim()
          ? <div className="note-embed__body user-text"><EmbedChain.Provider value={[...chain, id]}><Markdown source={text} taskId={noteParent(id)} /></EmbedChain.Provider></div>
          : <p className="text-faint">{t('This note is empty.')}</p>}
    </section>
  )
}

function partOf(source: string, section: string): { section: string | null; text: string } {
  const text = section ? sectionOf(source, section) : null
  return text === null ? { section: null, text: source } : { section, text }
}

/** Whole note, or one of its headings (D2). */
function SectionMenu({ headings, section, onSection }: { headings: string[]; section: string | null; onSection: (section: string) => void }) {
  if (headings.length === 0) return null
  return (
    <Menu kind="menu" label={t('Show')} trigger={<Icon name="chevron-down" size="xs" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ms-auto px-1 py-0.5" triggerProps={{ 'data-embed-sections': '' }}>
      <MenuItem label={t('Whole note')} icon={section === null ? 'check' : undefined} onSelect={() => onSection('')} />
      {headings.map((h, i) => <MenuItem key={`${i}:${h}`} label={h} icon={section === h ? 'check' : undefined} onSelect={() => onSection(h)} />)}
    </Menu>
  )
}
