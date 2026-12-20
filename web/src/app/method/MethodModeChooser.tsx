// "How you work" (OpenSpec change open-loops-method, design D2, D10; open-loops
// "Choosing how you work"): three choices as a radio group of cards, each with one
// sentence, "What is Open Loops?", and after choosing the method the offer of the
// starter contexts (when there is no context yet). Nothing is written about the offer. Plain
// words only (onboarding-plain-language): a method term is explained where it first shows.
import { useRef, useState, type KeyboardEvent } from 'react'
import { t, translatedMap } from '../../lib/i18n'
import { SETTINGS_COPY } from '../../lib/settingsCopy'
import { useAllLabels } from '../../lib/localData'
import { METHOD_NAME } from '../../lib/method'
import { METHOD_MODES, setMethodMode, type MethodMode } from '../../lib/method/mode'
import { createStarterContexts, hasContext, STARTER_CONTEXTS } from '../../lib/method/starter'
import { Button, Icon, Notice, type IconName } from '../../ui'
import { act } from '../actionError'
import { openHelp } from '../../lib/helpRequest'
import { METHOD_HELP_SCREENS } from '../help/MethodLink'
import { inlineKey } from '../../lib/direction'

// The three options' text is the How you work card's in the settings copy table (settings-copy D7).
const OPTIONS = SETTINGS_COPY['how-you-work'].options
export const MODE_LABEL = translatedMap<MethodMode>({ lists: OPTIONS.lists.label, companion: OPTIONS.companion.label, first: OPTIONS.first.label })
export const MODE_DESCRIPTION = translatedMap<MethodMode>({ lists: OPTIONS.lists.description, companion: OPTIONS.companion.description, first: OPTIONS.first.description })

const MODE_ICON: Record<MethodMode, IconName> = { lists: 'list-checks', companion: 'sparkles', first: 'layers' }

type Offer = 'contexts'

export function MethodModeChooser({ value, onChosen, writeOnChoose = true, offerPreselected = false, large = false }: {
  value: MethodMode
  /** Called after a choice (and after it is written, when `writeOnChoose`). */
  onChosen?: (mode: MethodMode) => void
  /** Write the preference at once (Settings); the first-run card writes when it moves on. */
  writeOnChoose?: boolean
  /** Show the offers for the preselected value too (the first-run card preselects Companion). */
  offerPreselected?: boolean
  /** The setup's large cards (full-page-setup D2): titles on one line where they fit, side by side from 1024 px. */
  large?: boolean
}) {
  const labels = useAllLabels()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const offersFor = (mode: MethodMode): Offer[] => (mode !== 'lists' && !hasContext(labels) ? ['contexts'] : [])
  const [offers, setOffers] = useState<Offer[]>(() => (offerPreselected ? offersFor(value) : []))
  const [done, setDone] = useState<string | null>(null)
  const choose = (mode: MethodMode) => {
    if (mode === value) return
    if (writeOnChoose) act(setMethodMode(mode))
    setDone(null)
    setOffers(offersFor(mode))
    onChosen?.(mode)
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowDown' || inlineKey(e) === 'ArrowRight' ? (i + 1) % METHOD_MODES.length
      : e.key === 'ArrowUp' || inlineKey(e) === 'ArrowLeft' ? (i - 1 + METHOD_MODES.length) % METHOD_MODES.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? METHOD_MODES.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    choose(METHOD_MODES[next])
    refs.current[next]?.focus()
  }
  const drop = (o: Offer) => setOffers((list) => list.filter((x) => x !== o))
  return (
    // The cards sit side by side only when the chooser itself is wide enough (a container
    // query, not the viewport): in the start guide's 28rem card they stack (issue 731).
    <div data-method-chooser className="@container/method">
      <div role="radiogroup" aria-label={t('How you work')} className={large ? 'grid gap-3 lg:grid-cols-3 lg:gap-4' : 'grid gap-2 @xl/method:grid-cols-3'}>
        {METHOD_MODES.map((mode, i) => {
          const on = mode === value
          return (
            <button key={mode} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
              data-method-mode={mode} onClick={() => choose(mode)} onKeyDown={(e) => onKey(e, i)}
              className={large
                ? `setup-card flex flex-col items-start gap-3 p-5 text-start lg:min-h-52 ${on ? 'setup-card--on' : ''}`
                : `touch-target rounded-card border p-3 text-start transition duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${on ? 'border-accent bg-accent-soft' : 'border-default bg-surface hover:bg-sunken'}`}>
              {large && <span className="flex size-11 items-center justify-center rounded-control bg-accent-soft text-accent" aria-hidden="true"><Icon name={MODE_ICON[mode]} /></span>}
              <span className={large ? 'block text-balance text-h2 text-default' : 'flex items-center gap-2 text-body font-semibold text-default hyphens-auto break-words'}>
                {!large && <Icon name={MODE_ICON[mode]} size="sm" className={on ? 'text-accent' : 'text-muted'} />}
                <span>{MODE_LABEL[mode]}</span>
              </span>
              <span className={large ? 'setup-text block text-muted' : 'mt-1 block text-meta text-muted'}>{MODE_DESCRIPTION[mode]}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2">
        <button type="button" className="text-meta text-accent underline" data-learn-method data-help-screen={METHOD_HELP_SCREENS.overview} aria-haspopup="dialog"
          onClick={(e) => openHelp(METHOD_HELP_SCREENS.overview, e.currentTarget)}>{t('What is {method}?', { method: METHOD_NAME })}</button>
      </p>
      {offers.includes('contexts') && (
        <div className="mt-3" data-offer="contexts">
          <Notice tone="info" action={<span className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => act(createStarterContexts().then((names) => { drop('contexts'); setDone(names.length ? t('Created {names}.', { names: names.join(', ') }) : null) }))}>{t('Create them')}</Button>
            <Button size="sm" variant="ghost" onClick={() => drop('contexts')}>{t('No thanks')}</Button>
          </span>}>
            {t('Add four context labels, {names}? A context is where or how you can do a task; any label starting with @ is one.', { names: STARTER_CONTEXTS.map((n) => t(n)).join(', ') })}
          </Notice>
        </div>
      )}
      {done && <p role="status" className="mt-2 text-meta text-muted">{done}</p>}
    </div>
  )
}
