import type { Meta, StoryObj } from '@storybook/react-vite'
import type { CSSProperties, ReactNode } from 'react'
import { px, Section, useComputed, useCssVars } from './tokens'

// Spacing, radii, widths, elevation, layers, breakpoints, focus and safe areas. Every
// number is read from the drawn element or the document, never copied
// (design-system-consolidation D1). Motion has its own page: Foundations → Motion.

function Measure({ cls, name, read, style, children }: { cls: string; name: string; read: (cs: CSSStyleDeclaration) => string; style?: CSSProperties; children?: ReactNode }) {
  const { ref, text } = useComputed<HTMLDivElement>(read)
  return (
    <li className="flex items-center gap-3">
      <span className="w-40 shrink-0 font-mono text-meta text-muted">{name} · {text}</span>
      <div ref={ref} className={cls} style={style}>{children}</div>
    </li>
  )
}

function Spacing() {
  return (
    <Section title="Spacing">
      <ul className="space-y-2">
        {[2, 3, 4, 6, 8].map((n) => (
          <Measure key={n} name={String(n)} cls="h-4 rounded-chip bg-accent" style={{ width: `calc(var(--spacing) * ${n})` }} read={(cs) => `${px(cs.width)} px`} />
        ))}
        <Measure name="row" cls="flex h-(--size-row) flex-1 items-center rounded-control border border-default bg-surface px-3 text-body" read={(cs) => `${px(cs.height)} px`}>
          A row
        </Measure>
      </ul>
    </Section>
  )
}

const PAGE = [
  ['gutter', 'h-4 w-page-gutter bg-accent'],
  ['top', 'h-4 w-page-top bg-accent'],
  ['row', 'h-4 w-page-row bg-accent'],
  ['gap', 'h-4 w-page-gap bg-accent'],
  ['section', 'h-4 w-page-section bg-accent'],
] as const

function PageSpacing() {
  return (
    <Section title="Page spacing">
      <ul className="space-y-2">
        {PAGE.map(([name, cls]) => <Measure key={name} name={`page-${name}`} cls={`rounded-mark ${cls}`} read={(cs) => `${px(cs.width)} px`} />)}
      </ul>
    </Section>
  )
}

const RADII = {
  mark: 'rounded-mark', box: 'rounded-box', chip: 'rounded-chip', control: 'rounded-control',
  card: 'rounded-card', surface: 'rounded-surface', popover: 'rounded-popover', full: 'rounded-full',
} as const

function Radius() {
  return (
    <Section title="Radius">
      <ul className="flex flex-wrap gap-4">
        {Object.entries(RADII).map(([name, cls]) => <RadiusTile key={name} name={name} cls={cls} />)}
      </ul>
    </Section>
  )
}

function RadiusTile({ name, cls }: { name: string; cls: string }) {
  const { ref, text } = useComputed<HTMLLIElement>((cs) => (name === 'full' ? 'full' : `${px(cs.borderTopLeftRadius)} px`))
  return <li ref={ref} className={`flex h-20 w-28 flex-col items-center justify-center border border-input bg-surface text-meta ${cls}`}><span>{name}</span><span className="text-muted">{text}</span></li>
}

const WIDTHS = [['narrow', 'max-w-narrow'], ['reading', 'max-w-reading'], ['wide', 'max-w-wide'], ['text', 'max-w-text']] as const

function Widths() {
  return (
    <Section title="Reading widths">
      <ul className="space-y-2">
        {WIDTHS.map(([name, cls]) => (
          <Measure key={name} name={name} cls={`h-4 w-full rounded-mark bg-accent ${cls}`} read={(cs) => cs.maxWidth} />
        ))}
      </ul>
    </Section>
  )
}

function Elevation() {
  return (
    <Section title="Elevation">
      <div className="flex flex-wrap gap-6">
        {[['border border-default', 'Cards: a border, no shadow'], ['shadow-2 bg-raised dark:border dark:border-default', 'shadow-2 · popovers'], ['shadow-3 bg-raised dark:border dark:border-default', 'shadow-3 · dialogs']].map(([cls, label]) => (
          <div key={label} className={`flex h-24 w-36 items-center justify-center rounded-card bg-surface text-meta ${cls}`}>{label}</div>
        ))}
      </div>
    </Section>
  )
}

const LAYERS = {
  raised: 'z-raised', sticky: 'z-sticky', panel: 'z-panel', bar: 'z-bar', drawer: 'z-drawer',
  toast: 'z-toast', overlay: 'z-overlay', cover: 'z-cover', tooltip: 'z-tooltip',
} as const

function Layers() {
  return (
    <Section title="Stacking layers">
      <ol className="relative h-72 max-w-md">
        {Object.entries(LAYERS).map(([name, cls], i) => <Layer key={name} name={name} cls={cls} i={i} />)}
      </ol>
    </Section>
  )
}

function Layer({ name, cls, i }: { name: string; cls: string; i: number }) {
  const { ref, text } = useComputed<HTMLLIElement>((cs) => cs.zIndex)
  return (
    <li ref={ref} className={`absolute flex h-10 w-56 items-center rounded-control border border-default bg-raised px-3 text-meta shadow-2 ${cls}`}
      style={{ insetInlineStart: `${i * 1.25}rem`, top: `${i * 1.75}rem` }}>
      <span className="font-mono">z-{name}</span><span className="ms-auto text-muted">{text}</span>
    </li>
  )
}

const BREAKPOINTS = ['sm', 'md', 'lg', 'xl'] as const
const ACTIVE: Record<(typeof BREAKPOINTS)[number], string> = { sm: 'hidden sm:inline', md: 'hidden md:inline', lg: 'hidden lg:inline', xl: 'hidden xl:inline' }

function Breakpoints() {
  const values = useCssVars(BREAKPOINTS.map((b) => `--breakpoint-${b}`))
  return (
    <Section title="Breakpoints">
      <ul className="space-y-1 text-meta">
        {BREAKPOINTS.map((b) => (
          <li key={b} className="flex gap-3">
            <span className="w-40 font-mono text-muted">{b}{values[`--breakpoint-${b}`] ? ` · ${values[`--breakpoint-${b}`]}` : ''}</span>
            <span className={`${ACTIVE[b]} text-strong`}>Active at this width</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function FocusRing() {
  return (
    <Section title="Focus ring">
      <div className="flex flex-wrap gap-4">
        <button type="button" className="rounded-control border border-default bg-surface px-3 py-2 text-body outline-2 outline-offset-2 outline-focus">Control</button>
        <span className="rounded-card border border-default bg-surface px-3 py-6 text-body outline-2 -outline-offset-2 outline-focus">Row or card, inset</span>
      </div>
    </Section>
  )
}

const SAFE = ['top', 'right', 'bottom', 'left'] as const

function SafeAreas() {
  const values = useCssVars(SAFE.map((s) => `--safe-${s}`))
  return (
    <Section title="Safe areas">
      <ul className="space-y-1 text-meta">
        {SAFE.map((s) => <li key={s} className="font-mono text-muted">--safe-{s} · {values[`--safe-${s}`] || '0px'}</li>)}
      </ul>
    </Section>
  )
}

const meta: Meta = { title: 'Foundations/Layout' }
export default meta
export const SpacingScale: StoryObj = { name: 'Spacing', render: () => <Spacing /> }
export const PageSpacingScale: StoryObj = { name: 'Page spacing', render: () => <PageSpacing /> }
export const RadiusScale: StoryObj = { name: 'Radius', render: () => <Radius /> }
export const WidthScale: StoryObj = { name: 'Reading widths', render: () => <Widths /> }
export const ElevationScale: StoryObj = { name: 'Elevation', render: () => <Elevation /> }
export const LayerScale: StoryObj = { name: 'Stacking layers', render: () => <Layers /> }
export const BreakpointScale: StoryObj = { name: 'Breakpoints', render: () => <Breakpoints /> }
export const Focus: StoryObj = { name: 'Focus ring', render: () => <FocusRing /> }
export const SafeAreaInsets: StoryObj = { name: 'Safe areas', render: () => <SafeAreas /> }
