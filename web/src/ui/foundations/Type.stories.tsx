import type { Meta, StoryObj } from '@storybook/react-vite'
import { px, Section, useComputed } from './tokens'

// Each line prints the size, line height, weight and tracking its class computes to,
// so the page cannot drift from index.css (design-system-consolidation D1).
const SCALE = [
  ['text-display', 'display', 'Wednesday 21 October'],
  ['text-h1', 'h1', 'Today'],
  ['text-h2', 'h2', 'Upcoming this week'],
  ['text-title', 'title', 'Kitchen renovation'],
  ['text-h3', 'h3', 'Home renovation'],
  ['text-prose', 'prose', 'Ask the plumber whether the old pipes can stay behind the new cabinet.'],
  ['text-body', 'body', 'Call the plumber about the kitchen sink before Friday.'],
  ['text-meta', 'meta', 'Due tomorrow · #home · 2 comments'],
  ['text-hint', 'hint', 'Ctrl + Enter'],
] as const

function Step({ cls, name, sample }: { cls: string; name: string; sample: string }) {
  const { ref, text } = useComputed<HTMLSpanElement>((cs) => {
    const track = cs.letterSpacing === 'normal' ? '' : ` · ${px(cs.letterSpacing)}px`
    return `${name} · ${px(cs.fontSize)}/${px(cs.lineHeight)} · ${cs.fontWeight}${track}`
  })
  return (
    <li className="grid gap-1 sm:grid-cols-[14rem_1fr] sm:items-baseline">
      <span className="font-mono text-meta text-muted" data-type-step={name}>{text}</span>
      <span ref={ref} className={`${cls} text-default`}>{sample}</span>
    </li>
  )
}

function Type() {
  return (
    <Section title="Type scale">
      <ul className="space-y-4">
        {SCALE.map(([cls, name, sample]) => <Step key={cls} cls={cls} name={name} sample={sample} />)}
      </ul>
      <p className="text-body">
        <span className="font-normal">Regular 400</span> · <span className="font-medium">Medium 500</span> · <span className="font-semibold">Semibold 600</span> · <em>synthesised italic</em> · <span className="tabular-nums">0123456789</span>
      </p>
      <div className="grid gap-2 sm:grid-cols-2" data-optical-size>
        <div>
          <p className="font-mono text-meta text-muted">Optical size auto (the Display cut)</p>
          <p className="text-display text-default">Quiet desk 09:30</p>
        </div>
        <div>
          <p className="font-mono text-meta text-muted">Optical size fixed at 14 (the Text cut)</p>
          <p className="text-display text-default" style={{ fontVariationSettings: '"opsz" 14' }}>Quiet desk 09:30</p>
        </div>
      </div>
    </Section>
  )
}

const meta: Meta<typeof Type> = { title: 'Foundations/Type', component: Type }
export default meta
export const Default: StoryObj<typeof Type> = {}
