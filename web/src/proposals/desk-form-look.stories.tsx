import type { Meta, StoryObj } from '@storybook/react-vite'
import { Suspense, useState, type ReactNode } from 'react'
import { deriveAccent } from '../lib/accentDerive'
import { customAccentStyle } from '../lib/appearance'
import { Button, Field, Input, LazyAccentPicker, Select, Textarea } from '../ui'

// OpenSpec change desk-form-look: a request form's own look (logo, the name beside it, an
// introduction and a colour) on the public page /f/<token>. The maintainer chose A "Sobria" on a
// clickable prototype: logo and name on top, then the form's name, the introduction, a rule and
// the form, on the page's own background; the colour only on the Send button, links and focus.
// Not chosen: B (a band in the colour behind the heading, the form in a card over it) and C (two
// columns, a tinted panel beside the form). Deleted when the change is archived.
const look = {
  brand: 'Studio Verdi',
  intro: 'Write to us here for faults and requests. We answer within one working day, Monday to Friday.',
  accent: '#c2410c', // token-lint-allow: a picked colour is data, not styling
}

/** The logo as the page would show the uploaded picture: a fixture monogram here. */
function Logo({ size = 'h-11 w-11 text-body' }: { size?: string }) {
  return <span aria-label="Logo" role="img" className={`${size} inline-flex shrink-0 items-center justify-center rounded-xl bg-accent font-bold text-on-accent`}>SV</span>
}

function Fields() {
  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <Field label="Subject *"><Input defaultValue="The printer on floor 2 does not print" /></Field>
      <Field label="Details" description="What happened, and since when"><Textarea rows={4} /></Field>
      <Field label="Device">
        <Select defaultValue="Printer"><option value="Printer">Printer</option><option value="Laptop">Laptop</option><option value="Phone">Phone</option></Select>
      </Field>
      <Button variant="secondary" icon="paperclip">Attach files</Button>
      <Field label="Your name *"><Input autoComplete="off" /></Field>
      <Field label="Your email *"><Input type="email" autoComplete="off" /></Field>
      <Button type="submit" variant="primary">Send</Button>
    </form>
  )
}

/** The public page with a look: the colour is the form's accent, derived as the app derives a custom accent. */
function Page({ embed = false, children }: { embed?: boolean; children?: ReactNode }) {
  return (
    <main data-accent="custom" style={customAccentStyle(deriveAccent(look.accent))} className={embed ? 'w-full bg-canvas p-4' : 'mx-auto min-h-dvh w-full max-w-xl bg-canvas px-4 pb-8 pt-8 sm:px-6'}>
      <header className="mb-6 space-y-5">
        {!embed && <div className="flex items-center gap-3"><Logo /><span className="user-text text-body font-semibold text-strong">{look.brand}</span></div>}
        <div className="space-y-2">
          <h1 className="user-text text-h1 font-semibold text-strong">Printer support</h1>
          <p className="user-text text-prose text-muted">{look.intro}</p>
        </div>
        <hr className="border-default" />
      </header>
      {children ?? <Fields />}
    </main>
  )
}

/** The builder's new part: Look, below the form's fields, for the owner and admins. */
function LookSection() {
  const [accent, setAccent] = useState<string | undefined>(look.accent)
  const [picking, setPicking] = useState(false)
  return (
    <section className="max-w-lg space-y-4 rounded-card border border-default bg-surface p-4" aria-labelledby="look">
      <h2 id="look" className="text-title text-strong">Look</h2>
      <Field label="Logo">
        <div className="flex items-center gap-3"><Logo size="h-14 w-14 text-title" /><Button variant="secondary">Change</Button><Button variant="ghost">Remove</Button></div>
      </Field>
      <Field label="Name beside the logo"><Input defaultValue={look.brand} maxLength={60} /></Field>
      <Field label="Introduction"><Textarea rows={3} defaultValue={look.intro} maxLength={500} /></Field>
      <Field label="Colour">
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setPicking((p) => !p)}>
            <span aria-hidden className="h-4 w-4 rounded-full" style={accent ? { background: accent } : undefined} />{accent ? accent : 'App colour'}
          </Button>
          {accent && <Button variant="ghost" onClick={() => setAccent(undefined)}>Use the app colour</Button>}
        </div>
      </Field>
      {picking && <div className="w-80 max-w-full rounded-card border border-default bg-surface p-3"><Suspense fallback={null}><LazyAccentPicker value={accent} onPick={setAccent} onDone={() => setPicking(false)} /></Suspense></div>}
    </section>
  )
}

const meta: Meta = { title: 'Proposals/desk-form-look', tags: ['no-visual', '!autodocs'], parameters: { layout: 'fullscreen' } }
export default meta
export const APage: StoryObj = { name: 'A: Form page', render: () => <Page /> }
export const AEmbedded: StoryObj = { name: 'A: Embedded in a site', render: () => <Page embed /> }
export const ABuilder: StoryObj = { name: 'A: Look in the builder', render: () => <div className="p-4"><LookSection /></div> }
