// The first-run setup (OpenSpec change full-page-setup; first-run "Full-page setup"):
// the first time an account opens the app, a full page over it, always on the dark
// stage of design D2, one step at a time: Welcome, How do you work?, What is it for?
// (a start that preselects features), Turn on what you need (the default workspace's
// switches, preselected by the start) and It's all set (what was chosen, the support
// links with the supporter badge's switch, Open OpenTodo). A person who cannot change the workspace's switches skips the
// two feature steps. Every way of leaving (Skip setup, Escape, Open OpenTodo) finishes
// it; the host writes `first_run` (and `welcome`) when it opened on its own.
// Writes: the "How you work" preference on leaving its step, the feature switches in one
// PATCH on leaving theirs (online only), nothing else.
import { Suspense, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { BrandMark, BrandWordmark, Button, Icon, useOverlay, useOverlayRoot } from '../ui'
import { createPortal } from 'react-dom'
import { FEATURE_DISCOVERY_ORDER, featureName, type FeatureId } from '../lib/features'
import { formatList, t } from '../lib/i18n'
import { useWorkspaceState } from '../lib/localData'
import { lazy } from '../lib/lazy'
import { useOnline } from '../lib/online'
import { createSampleTasks } from '../lib/sampleTasks'
import { featureChanges, featuresOn, presetFeatures, presetLabel, SETUP_PRESETS, type SetupPresetId } from '../lib/setupPresets'
import { METHOD_NAME } from '../lib/method'
import { useMethodMode, setMethodMode, type MethodMode } from '../lib/method/mode'
import { workspaceApi } from '../lib/workspaceApi'
import { act } from './actionError'
import { MethodModeChooser, MODE_LABEL } from './method/MethodModeChooser'
import { CoffeeButton, SponsorLink } from './WelcomeNote'
import { REPO_URL } from './WelcomeDialog'
import { manages } from './workspaceRoles'
import WorkspaceFeatures from './WorkspaceFeatures'

const SetupBadgeConsent = lazy(() => import('./supporter/BadgeConsent'))

export type SetupStep = 'welcome' | 'work' | 'preset' | 'features' | 'done'
const ALL_STEPS: SetupStep[] = ['welcome', 'work', 'preset', 'features', 'done']

/**
 * The setup. `fresh`: it opened on its own on a new account, so the first start is
 * preselected and the sample tasks are offered; reopened from Settings it starts from
 * the workspace's switches as they are. `onClose` runs on every way out.
 */
export function Setup({ fresh, sampleOffer = false, onClose, initialStep = 'welcome' }: {
  fresh: boolean; sampleOffer?: boolean; onClose: () => void; initialStep?: SetupStep
}) {
  const ws = useWorkspaceState().list.find((w) => w.default)
  const online = useOnline()
  const canManage = !!ws && manages(ws.role)
  const steps = useMemo(() => ALL_STEPS.filter((s) => canManage || (s !== 'preset' && s !== 'features')), [canManage])
  // The step by name: the feature steps join or leave the list once the workspace has loaded.
  const [wanted, setStep] = useState<SetupStep>(initialStep)
  const step = steps.includes(wanted) ? wanted : 'welcome'
  const index = steps.indexOf(step)
  const current = useMethodMode()
  // Simple lists stays preselected on a new account; reopened, the choice as it is.
  const [method, setMethod] = useState<MethodMode>(fresh ? 'lists' : current)
  const [preset, setPreset] = useState<SetupPresetId | 'basics' | null>(fresh ? 'personal' : null)
  // Until a start or a switch is chosen: the first start on a new account, else the workspace's switches as they are (read once loaded).
  const [picked, setChosen] = useState<FeatureId[] | null>(null)
  const chosen = picked ?? (fresh ? presetFeatures('personal') : featuresOn(ws))
  const panel = useRef<HTMLDivElement>(null)
  const headingId = useId()
  useOverlay({ panel, onClose, blocking: true })

  const pick = (id: SetupPresetId | null) => {
    setPreset(id ?? 'basics')
    setChosen(presetFeatures(id))
  }
  const toggle = (id: FeatureId) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])
  const go = (to: number) => {
    setStep(steps[Math.max(0, Math.min(to, steps.length - 1))])
    panel.current?.scrollTo?.({ top: 0 })
  }
  const next = () => {
    // The preference is local: written before the next step shows, as the old guide did.
    if (step === 'work') { act(setMethodMode(method).then(() => go(index + 1))); return }
    if (step === 'features' && ws && online) {
      const changes = featureChanges(ws, chosen)
      if (changes) act(workspaceApi.update(ws.id, { features: changes }))
    }
    if (step === 'done') onClose()
    else go(index + 1)
  }
  // What It's all set names: the chosen switches when they were written, else the workspace's.
  const doneFeatures = FEATURE_DISCOVERY_ORDER.filter((id) => (canManage && online ? chosen : featuresOn(ws)).includes(id))

  const body: Record<SetupStep, ReactNode> = {
    welcome: (
      <div className="flex flex-col gap-6 sm:gap-7" data-setup-welcome>
        <h2 id={headingId} className="setup-display text-[clamp(3rem,9vw,6.5rem)]">{t('Welcome to OpenTodo.')}</h2>
        <div className="flex max-w-[40rem] flex-col gap-2 text-[clamp(1.125rem,2vw,1.375rem)] leading-normal text-muted">
          <p>{t('A quiet place for everything you have to do.')}</p>
          <p>{t('It runs on your own server. No ads, no tracking.')}</p>
          <p>{t('Start small, and turn on more whenever you like.')}</p>
        </div>
      </div>
    ),
    work: (
      <div className="flex flex-col gap-8" data-setup-work>
        {/* What the choice is about, before the choice (onboarding-plain-language D1). */}
        <StepHeading id={headingId} title={t('How do you work?')} intro
          line={t('{method} is an optional way to clear your head: write everything down, decide what each thing needs, and look back weekly. Choose how much of it you want; you can change this in Settings.', { method: METHOD_NAME })} />
        <MethodModeChooser value={method} onChosen={setMethod} writeOnChoose={false} large />
      </div>
    ),
    preset: (
      <div className="flex flex-col gap-8" data-setup-preset>
        <StepHeading id={headingId} title={t('What is it for?')} line={t('Pick a start. The next step shows what it turns on.')} />
        <div role="radiogroup" aria-labelledby={headingId} className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {SETUP_PRESETS.map((p) => {
            const on = preset === p.id
            return (
              <button key={p.id} type="button" role="radio" aria-checked={on} data-setup-preset-option={p.id} onClick={() => pick(p.id)}
                className={`setup-card flex flex-col items-start gap-2 p-5 text-start ${on ? 'setup-card--on' : ''}`}>
                <span className="flex items-center gap-3 text-h2">
                  <Icon name={p.icon} className="text-accent" />
                  {t(p.label)}
                </span>
                <span className="setup-text text-muted">{t(p.line)}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {p.features.map((id) => <span key={id} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-meta font-medium text-on-accent-soft">{featureName(id)}</span>)}
                </span>
              </button>
            )
          })}
        </div>
        <button type="button" data-setup-basics aria-pressed={preset === 'basics'} onClick={() => pick(null)}
          className="touch-target self-start text-body text-muted underline underline-offset-4 hover:text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          {t('Start with just the basics')}
        </button>
      </div>
    ),
    features: (
      <div className="flex flex-col gap-8" data-setup-features>
        <StepHeading id={headingId} title={t('Turn on what you need.')}
          line={preset && preset !== 'basics' ? t('Turned on for {start}. Inbox, Today and your lists are always there.', { start: presetLabel(preset) }) : t('Inbox, Today and your lists are always there.')} />
        {!online && <p className="text-body text-muted" data-setup-offline>{t('Turning these on needs a connection to your server.')}</p>}
        {ws && <WorkspaceFeatures ws={ws} online={online} described wide chosen={chosen} onToggle={toggle} />}
      </div>
    ),
    done: (
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12" data-setup-done>
        <div className="flex flex-col gap-5">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent" aria-hidden="true"><Icon name="check" size="lg" /></span>
          <h2 id={headingId} className="setup-display text-[clamp(3rem,8vw,5.5rem)]">{t('It’s all set.')}</h2>
          <p className="setup-lead text-muted" data-setup-summary>
            {doneFeatures.length
              ? t('{mode}, with {features}. Everything can change later in Settings.', { mode: MODE_LABEL[method], features: formatList(doneFeatures.map(featureName)) })
              : t('{mode}, with just the basics. Everything can change later in Settings.', { mode: MODE_LABEL[method] })}
          </p>
        </div>
        <div className="setup-card flex flex-col gap-4 p-6" data-setup-support>
          <p className="text-h2">{t('Free, open and yours.')}</p>
          <p className="text-body text-muted">{t('No ads, no investors. If OpenTodo helps you, you can help it grow.')}</p>
          <CoffeeButton className="min-h-11" />
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" data-setup-star
            className="flex min-h-11 items-center justify-center gap-2 rounded-control border border-default px-4 py-2.5 text-body font-semibold hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            <Icon name="star" />
            {t('Star OpenTodo on GitHub')}
          </a>
          <SponsorLink />
          <Suspense fallback={null}><SetupBadgeConsent /></Suspense>
        </div>
      </div>
    ),
  }

  const tree = (
    // Always the dark stage (design D2), whatever the app's theme; the person's accent stays.
    <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1} data-theme="dark" data-setup={step}
      className="setup-stage fixed inset-0 z-overlay flex flex-col overflow-y-auto ps-safe pe-safe overscroll-contain text-default outline-none"
      onKeyDown={(e) => e.stopPropagation()}>
      <header className="flex items-center justify-between gap-4 px-6 pt-[max(1.5rem,var(--safe-top))] sm:px-12">
        <span className="flex items-center gap-2.5"><BrandMark size={24} variant="colour" /><BrandWordmark className="text-title" /></span>
        <ol className="flex gap-1.5" aria-label={t('Step {n} of {count}', { n: index + 1, count: steps.length })}>
          {steps.map((s, i) => <li key={s} aria-hidden="true" className={`h-1 rounded-full transition-all duration-(--duration-ui) ${i === index ? 'w-7' : 'w-2.5'} ${i <= index ? 'bg-accent' : 'setup-dot'}`} />)}
        </ol>
        {step === 'done'
          ? <span className="w-20" />
          : <Button variant="ghost" size="sm" className="text-muted" data-setup-skip onClick={onClose}>{t('Skip setup')}</Button>}
      </header>
      <main className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-12">
        <div className="setup-step mx-auto w-full max-w-[65rem]" key={step}>{body[step]}</div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-3 px-6 pb-[max(2rem,var(--safe-bottom))] sm:px-12">
        <span>{index > 0 && step !== 'done' && <Button variant="ghost" className="text-muted" data-setup-back onClick={() => go(index - 1)}>{t('Back')}</Button>}</span>
        <span className="flex flex-wrap items-center justify-end gap-3">
          {step === 'done' && sampleOffer && (
            <Button variant="ghost" icon="rocket" data-setup-sample onClick={() => act(createSampleTasks().then(onClose))}>{t('Start with three sample tasks')}</Button>
          )}
          <Button variant="primary" size="lg" className="setup-next" iconEnd="arrow-right" data-setup-next data-autofocus onClick={next}>
            {step === 'welcome' ? t('Let’s set it up') : step === 'done' ? t('Open OpenTodo') : t('Continue')}
          </Button>
        </span>
      </footer>
    </div>
  )
  const root = useOverlayRoot()
  return root ? createPortal(tree, root) : tree
}

function StepHeading({ id, title, line, intro = false }: { id: string; title: string; line: string; intro?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 id={id} className="setup-display text-[clamp(2.5rem,6vw,4rem)]">{title}</h2>
      <p className="setup-lead max-w-[48rem] text-muted" data-first-run-method-intro={intro || undefined}>{line}</p>
    </div>
  )
}
