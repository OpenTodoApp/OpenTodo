import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState, type ReactNode } from 'react'
import { setShortcutHints, shortcutHintsOn } from '../lib/shortcutHints'
import { Icon } from './Icon'
import { Kbd, KeySequence, Keys, type KbdProps } from './Kbd'

// Keycaps (keyboard-shortcuts, design-system "Keyboard hints on touch devices"): one
// key or chord, a sequence as tooltips spell it, a registry entry as the cheat sheet
// lists it, and a chrome hint that follows "Show shortcut hints".
const meta: Meta<KbdProps> = {
  title: 'UI/Kbd',
  component: Kbd,
  args: { k: 'Ctrl+Enter', only: false, hint: false },
}
export default meta
type Story = StoryObj<KbdProps>

export const Playground: Story = {
  render: (args) => <p className="text-body text-muted">Press <Kbd {...args} /> to save.</p>,
}

export const ChordsAndSequences: Story = {
  name: 'Chords and sequences',
  render: () => (
    <div className="space-y-3 text-body">
      <p className="flex items-center gap-2"><Kbd k="Esc" only /><Kbd k="Shift+Enter" only /><Kbd k="Alt+↑" only /></p>
      <p className="flex items-center gap-2">Go to Today <KeySequence keys="g t" /></p>
      <p className="flex items-center gap-2">Choose <Kbd only><Icon name="arrow-up" size="xs" /><span className="sr-only">Up</span></Kbd><Kbd only><Icon name="arrow-down" size="xs" /><span className="sr-only">Down</span></Kbd></p>
    </div>
  ),
}

export const Alternatives: Story = {
  render: () => (
    <div className="w-72 space-y-2 text-body">
      <p className="flex items-center justify-between gap-3">Next task <Keys keys={['j', '↓']} /></p>
      <p className="flex items-center justify-between gap-3">Go to Inbox <Keys keys={['g i']} /></p>
      <p className="flex items-center justify-between gap-3">Move <Keys keys={['Drag (touch: press and hold)']} /></p>
    </div>
  ),
}

/** Sets "Show shortcut hints" while the story is shown, then puts the device's choice back. */
function WithHints({ on, children }: { on: boolean; children: ReactNode }) {
  const [before] = useState(() => {
    const was = shortcutHintsOn()
    setShortcutHints(on)
    return was
  })
  useEffect(() => () => setShortcutHints(before), [before])
  return <>{children}</>
}

const hintLines = (
  <div className="space-y-2 text-body text-muted">
    <p>Open it with <Kbd k="a" hint />.</p>
    <p className="flex items-center gap-2">Archive <Kbd k="e" hint only /></p>
  </div>
)

/** A chrome hint with the preference on: a keycap. */
export const HintsOn: Story = { name: 'Hints on', render: () => <WithHints on>{hintLines}</WithHints> }
/** Off (the default): plain text in a sentence, nothing on a keys-only line. */
export const HintsOff: Story = { name: 'Hints off', render: () => <WithHints on={false}>{hintLines}</WithHints> }

/** ← and → follow the reading direction; ↑ and ↓ do not move. */
export const RightToLeft: Story = {
  name: 'Right to left',
  parameters: { direction: 'rtl' },
  render: () => (
    <p className="flex items-center gap-2 text-body"><Kbd k="←" only /><Kbd k="Alt+→" only /><Kbd k="↑" only /><KeySequence keys="g ←" /></p>
  ),
}
