import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { PersonFace, personHue } from '../app/people/PersonFace'
import { currentLanguage } from '../lib/i18n'
import { Badge, Button, Icon, IconButton, SegmentedControl, Textarea } from '../ui'

// Design proposal for OpenSpec change person-page (phase 2 of the People plan): what is said
// most often stands under the name, a detail is corrected where it is read, and one Add
// replaces the + of every empty group. A leaves the coloured band out on a phone, where it
// takes the first eighth of the screen; B keeps it. A picture chosen for the top stays in both.
// Deleted when the change is archived.

/** The maintainer looks at these in Italian. */
const w = (en: string, it: string) => (currentLanguage() === 'it' ? it : en)
const MARTA = { id: 'p-marta', name: 'Marta Ferri' }
const LENA = { id: 'p-lena', name: 'Lena Vogel' }
const NORA = { id: 'p-nora', name: 'Nora Diaz' }
const CARD = 'max-md:overflow-hidden max-md:rounded-phone-card max-md:bg-surface max-md:shadow-1 max-md:dark:bg-raised'
const HEADING = 'text-meta font-semibold text-muted'
const nothing = () => undefined

interface Look { band: boolean; bare?: boolean }

function Bar({ name }: { name?: string }) {
  return (
    <div className="flex h-12 items-center gap-1 md:border-b md:border-soft">
      <IconButton icon="arrow-left" label="Back" onClick={nothing} />
      <span className="min-w-0 flex-1 text-meta text-muted max-md:invisible">{name ?? w('People', 'Persone')}</span>
      <IconButton icon="ellipsis" label="More" onClick={nothing} />
    </div>
  )
}

/** In touch today with the other days in its arrow. */
function Heard({ wide }: { wide?: boolean }) {
  return (
    <span className={`flex gap-px ${wide ? 'flex-1' : ''}`}>
      <Button variant="primary" size="sm" icon="check" className={`rounded-e-none ${wide ? 'flex-1' : ''}`} onClick={nothing}>{w('In touch today', 'Sentiti oggi')}</Button>
      <Button variant="primary" size="sm" className="rounded-s-none px-2" aria-label={w('Another day', 'Un altro giorno')} onClick={nothing}><Icon name="chevron-down" size="xs" /></Button>
    </span>
  )
}

function Under({ bare }: { bare?: boolean }) {
  return (
    <p className="text-body text-muted">
      {!bare && <><span className="text-warning">{w('6 weeks ago', '6 settimane fa')}</span> · </>}
      <button type="button" className="inline-flex items-center gap-1 rounded-control hover:text-default">{bare ? w('No rhythm', 'Nessun ritmo') : w('Every month', 'Ogni mese')}<Icon name="chevron-down" size="xs" /></button>
      {!bare && <span className="block text-accent">{w('Birthday in 7 days', 'Compleanno tra 7 giorni')}</span>}
    </p>
  )
}

function Head({ band, bare }: Look) {
  const who = bare ? LENA : MARTA
  return (
    <section className="mb-5" data-hue={personHue(who.id)}>
      <div className={`h-20 rounded-card bg-hue-solid/30 max-md:mt-1 max-md:h-14 ${band ? '' : 'max-md:hidden'}`} />
      <div className={`flex gap-4 px-1 md:-mt-9 md:items-end md:ps-4 ${band ? 'max-md:-mt-7 max-md:flex-col max-md:gap-2' : 'items-center max-md:pt-1'}`}>
        <PersonFace person={who} size="hero" className={band ? 'ring-4 ring-canvas md:ring-(--ot-surface)' : 'md:ring-4 md:ring-(--ot-surface)'} />
        <div className="min-w-0 flex-1 md:pt-11">
          <p className="user-text text-display text-strong">{who.name}</p>
          <Under bare={bare} />
        </div>
        <div className="flex gap-2 max-md:hidden"><Heard />{!bare && <><Button size="sm" icon="phone" onClick={nothing}>{w('Call', 'Chiama')}</Button><Button size="sm" icon="mail" onClick={nothing}>Email</Button></>}<Button size="sm" icon="plus" onClick={nothing}>{w('Add', 'Aggiungi')}</Button></div>
      </div>
      <div className="mt-4 flex gap-2 md:hidden">
        <Heard wide />
        {!bare && <><IconButton variant="secondary" icon="phone" label="Call" onClick={nothing} /><IconButton variant="secondary" icon="mail" label="Email" onClick={nothing} /></>}
      </div>
    </section>
  )
}

function Group({ title, tasks }: { title: string; tasks: string[] }) {
  return (
    <section className="mb-5">
      <h2 className={`flex items-center gap-2 pb-2 md:border-b md:border-soft md:ps-8 ${HEADING}`}>{title}<span className="font-normal tabular-nums">{tasks.length}</span></h2>
      <ul className={`${CARD} max-md:divide-y max-md:divide-soft`}>
        {tasks.map((x) => <li key={x} className="flex min-h-10 items-center gap-3 px-1 text-body text-default max-md:min-h-12 max-md:px-4"><span aria-hidden className="size-4.5 shrink-0 rounded-full border-[1.5px] border-strong" />{x}</li>)}
      </ul>
    </section>
  )
}

/** A line of a section: what it says; `call` is one that calls, writes or opens. */
const Line = ({ label, children, call, icon }: { label?: string; children: ReactNode; call?: boolean; icon?: ReactNode }) => (
  <li className="flex min-h-10 items-center gap-3 py-1 text-body max-md:min-h-12 max-md:px-4 max-md:py-2">
    {icon}
    <span className="min-w-0 flex-1">{label && <span className="block text-meta text-muted">{label}</span>}<span className={call ? 'text-accent' : 'text-default'}>{children}</span></span>
  </li>
)

function Section({ title, children, editing }: { title: string; children: ReactNode; editing?: boolean }) {
  return (
    <section>
      <div className="flex min-h-8 items-center justify-between">
        <h2 className={HEADING}>{title}</h2>
        {!editing && <IconButton icon="pencil" size="sm" label={`${w('Edit', 'Modifica')} ${title}`} onClick={nothing} className="text-faint" />}
      </div>
      {children}
    </section>
  )
}

function Details({ editing, bare }: { editing?: boolean; bare?: boolean }) {
  const add = bare
    ? [w('Phone', 'Telefono'), w('Birthday', 'Compleanno'), w('To remember', 'Da ricordare'), w('More…', 'Altro…')]
    : [w('Gift ideas', 'Idee regalo'), w('Address', 'Indirizzo'), w('More…', 'Altro…')]
  return (
    <div className="space-y-4">
      {!bare && <>
        <Section title={w('To remember', 'Da ricordare')} editing={editing}>
          {editing
            ? <div className="rounded-phone-card bg-surface p-3 shadow-1 dark:bg-raised md:rounded-card md:border md:border-default md:shadow-none">
                <Textarea aria-label={w('To remember', 'Da ricordare')} rows={3} defaultValue={w('Allergic to nuts. Nora is starting school in September.', 'Allergica alle noci. Nora inizia la scuola a settembre.')} />
                <div className="mt-2 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={nothing}>{w('Cancel', 'Annulla')}</Button><Button size="sm" variant="primary" onClick={nothing}>{w('Save', 'Salva')}</Button></div>
              </div>
            : <ul className={CARD}><Line>{w('Allergic to nuts. Nora is starting school in September.', 'Allergica alle noci. Nora inizia la scuola a settembre.')}</Line></ul>}
        </Section>
        <Section title={w('Dates', 'Date')}><ul className={CARD}><Line label={w('Birthday', 'Compleanno')}>{w('6 January 1988', '6 gennaio 1988')}<span className="text-accent"> · {w('turns 39', 'ne compie 39')}</span></Line></ul></Section>
        <Section title={w('About', 'Informazioni')}>
          <ul className={`${CARD} max-md:divide-y max-md:divide-soft`}>
            <Line label={w('Mobile', 'Cellulare')} call>+351 912 000 111</Line>
            <Line label="Email" call>marta@example.com</Line>
            <Line label={w('Lives in', 'Vive a')}>{w('Lisbon', 'Lisbona')}<span className="text-muted"> · 08:22</span></Line>
          </ul>
        </Section>
        <Section title={w('Circles and ties', 'Cerchie e legami')}>
          <ul className={`${CARD} max-md:divide-y max-md:divide-soft`}>
            <Line><Badge color="violet">{w('Close friends', 'Amici stretti')}</Badge></Line>
            <Line icon={<PersonFace person={NORA} size="md" />} label={w('Daughter', 'Figlia')}>{NORA.name}</Line>
          </ul>
        </Section>
      </>}
      <section>
        <h2 className={`pb-2 ${HEADING}`}>{w('Add', 'Aggiungi')}</h2>
        <div className="flex flex-wrap gap-2">{add.map((label) => <Button key={label} size="sm" icon="plus" onClick={nothing}>{label}</Button>)}</div>
      </section>
    </div>
  )
}

function Page({ side, editing, ...look }: Look & { side: 'open' | 'details'; editing?: boolean }) {
  const segments = <SegmentedControl fill label={w('Show', 'Mostra')} value={side} onChange={nothing} className="mb-4 w-full md:hidden"
    options={[{ id: 'open', label: w('Open', 'Aperti'), count: look.bare ? undefined : 4 }, { id: 'history', label: w('History', 'Storia') }, { id: 'details', label: w('Details', 'Dettagli') }] as { id: 'open' | 'details'; label: string }[]} />
  return (
    <div className="relative min-h-[46rem] md:rounded-card md:bg-surface md:px-6 md:pb-6">
      <Bar />
      <Head {...look} />
      {segments}
      <div className="gap-8 md:flex">
        <div className={`min-w-0 flex-1 ${side === 'open' ? '' : 'max-md:hidden'}`}>
          {look.bare
            ? <p className="py-6 text-body text-muted md:ps-8">{w('Nothing open with Lena.', 'Niente di aperto con Lena.')}</p>
            : <>
                <Group title={w('Waiting on', 'In attesa di')} tasks={[w('Photos from Porto', 'Foto di Porto')]} />
                <Group title={w('To talk about', 'Da parlarne')} tasks={[w('Ask how the move went', "Chiedere com'è andato il trasloco"), w('Holiday dates for August', 'Date delle vacanze di agosto')]} />
                <Group title={w('To do', 'Da fare')} tasks={[w('Return the tile catalogue', 'Restituire il catalogo delle piastrelle')]} />
                <div className="max-md:hidden">
                  <h2 className={`border-b border-soft ps-8 pb-2 ${HEADING}`}>{w('History', 'Storia')}</h2>
                  <p className="flex min-h-10 items-center gap-3 px-1 text-body text-default"><Icon name="phone" size="sm" className="text-faint" /><span className="flex-1">{w('The new job starts in March', 'Il nuovo lavoro inizia a marzo')}</span><span className="text-meta text-muted">{w('18 Nov', '18 nov')}</span></p>
                </div>
              </>}
        </div>
        <aside className={`md:w-72 md:shrink-0 md:border-s md:border-soft md:ps-6 ${side === 'details' ? '' : 'max-md:hidden'}`}><Details editing={editing} bare={look.bare} /></aside>
      </div>
      <button type="button" aria-label={w('Add', 'Aggiungi')} className="fixed end-5 bottom-5 flex size-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-3 md:hidden"><Icon name="plus" size="lg" /></button>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/person-page', tags: ['no-visual', '!autodocs'] }
export default meta
export const AOpen: StoryObj = { name: 'A: No band on a phone', render: () => <Page band={false} side="open" /> }
export const ADetails: StoryObj = { name: 'A: Correcting a detail', render: () => <Page band={false} side="details" editing /> }
export const ANew: StoryObj = { name: 'A: Somebody just added', render: () => <Page band={false} side="details" bare /> }
export const BOpen: StoryObj = { name: 'B: The band stays', render: () => <Page band side="open" /> }
export const BNew: StoryObj = { name: 'B: Somebody just added', render: () => <Page band side="details" bare /> }
