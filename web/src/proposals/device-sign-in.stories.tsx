import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useState } from 'react'
import { Button, Checkbox, Dialog, DialogFooter, Field, Input, RadioGroup } from '../ui'

// OpenSpec change device-sign-in, design D7: a person approves a device that has no keyboard. The
// code to compare comes first and large, above the name the device gave itself. A puts everything
// on one dialog; B asks for the code first and shows the access after it. The other two stories
// belong to both: a request for a workspace the person is not in, and /device without a code.
// Fixture: "Kitchen" asks for full access to Home and Garage. Deleted when the change is archived.
const noop = () => {}
const requested = ['Home', 'Garage']

/** The code to compare; without the question where there is nothing to approve. */
function Code({ ask = true }: { ask?: boolean }) {
  return (
    <div className="rounded-control border border-default bg-sunken px-3 py-4 text-center">
      <p className="font-mono text-display font-semibold tracking-widest text-strong">WDJB-MJHT</p>
      {ask && <p className="mt-1 text-body text-default">Does the device show this code?</p>}
    </div>
  )
}

function Warning() {
  return <p className="text-body text-muted">Only approve a device you are signing in now and have in front of you.</p>
}

function DeviceName() {
  return (
    <div>
      <p className="text-body font-semibold text-strong">Kitchen</p>
      <p className="text-meta text-muted">Named by the device</p>
    </div>
  )
}

/** What the device asks for: the person can choose less, never more. */
function Access({ only, onOnly }: { only: string[]; onOnly: (only: string[]) => void }) {
  const [scope, setScope] = useState<'full' | 'read'>('full')
  return (
    <>
      <RadioGroup label="Access" variant="list" value={scope} onChange={setScope}
        options={[{ value: 'full', label: 'See and change everything in these workspaces' }, { value: 'read', label: 'Only see everything in these workspaces' }]} />
      <div role="group" aria-label="Workspaces" className="flex flex-col items-start gap-2">
        <p className="text-body font-medium text-default">Workspaces</p>
        {requested.map((name) => (
          <Checkbox key={name} label={name} checked={only.includes(name)}
            onChange={(e) => onOnly(e.target.checked ? [...only, name] : only.filter((n) => n !== name))} />
        ))}
      </div>
    </>
  )
}

function Confirmation({ title, children, action, onAction = noop, off = false }: { title: string; children: ReactNode; action?: string; onAction?: () => void; off?: boolean }) {
  return (
    <Dialog title={title} onClose={noop} dismissable={false} size="sm" testId="device-sign-in">
      <div className="space-y-4">{children}</div>
      <DialogFooter className="mt-4">
        <Button variant="ghost" onClick={noop}>Cancel</Button>
        {action && <Button variant="primary" onClick={onAction} disabled={off}>{action}</Button>}
      </DialogFooter>
    </Dialog>
  )
}

function OneStep() {
  const [only, setOnly] = useState(requested)
  return (
    <Confirmation title="Sign in a device" action="Approve" off={only.length === 0}>
      <Code />
      <DeviceName />
      <Access only={only} onOnly={setOnly} />
      <Warning />
    </Confirmation>
  )
}

function TwoSteps({ start }: { start: 1 | 2 }) {
  const [step, setStep] = useState(start)
  const [only, setOnly] = useState(requested)
  if (step === 1) {
    return (
      <Confirmation title="Compare the code" action="It matches" onAction={() => setStep(2)}>
        <Code />
        <Warning />
      </Confirmation>
    )
  }
  return (
    <Confirmation title="Sign in a device" action="Approve" off={only.length === 0}>
      <DeviceName />
      <Access only={only} onOnly={setOnly} />
    </Confirmation>
  )
}

function CodePage() {
  const [code, setCode] = useState('')
  return (
    <Confirmation title="Sign in a device" action="Continue" off={code.trim() === ''}>
      <Field label="Code on the device">
        <Input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={20} />
      </Field>
    </Confirmation>
  )
}

const meta: Meta = { title: 'Proposals/device-sign-in', tags: ['no-visual', '!autodocs'] }
export default meta
export const AOneStep: StoryObj = { name: 'A: One step', render: () => <OneStep /> }
export const BCompare: StoryObj = { name: 'B: First the code', render: () => <TwoSteps start={1} /> }
export const BAccess: StoryObj = { name: 'B: Then the access', render: () => <TwoSteps start={2} /> }
export const NotInWorkspace: StoryObj = {
  name: 'Both: A workspace the person is not in',
  render: () => (
    <Confirmation title="Sign in a device">
      <Code ask={false} />
      <DeviceName />
      <p className="text-body text-default">This device asks for a workspace you are not in, so you can’t approve it.</p>
    </Confirmation>
  ),
}
export const AsksForCode: StoryObj = { name: 'Both: The page that asks for a code', render: () => <CodePage /> }
