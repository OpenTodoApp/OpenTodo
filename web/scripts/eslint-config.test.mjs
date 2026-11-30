// The hooks lint must stay load-bearing (OpenSpec web-lint-and-test-hygiene):
// a missing effect dependency, a conditional hook and a stale suppression fail it,
// and a suppression with a reason keeps passing.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ESLint } from 'eslint'

const cwd = fileURLToPath(new URL('..', import.meta.url))
const lint = async (code, filePath = 'src/app/Fixture.tsx') => {
  const [result] = await new ESLint({ cwd }).lintText(code, { filePath })
  return result.messages.map((m) => `${m.ruleId ?? 'directive'}: ${m.severity}`)
}

describe('eslint config', () => {
  it('reports a missing effect dependency as an error', async () => {
    const code = `import { useEffect, useState } from 'react'
export function A({ id }: { id: string }) {
  const [, set] = useState('')
  useEffect(() => { set(id) }, [])
  return null
}`
    expect(await lint(code)).toEqual(['react-hooks/exhaustive-deps: 2'])
  })

  it('reports a conditional hook as an error', async () => {
    const code = `import { useState } from 'react'
export function A({ on }: { on: boolean }) {
  if (on) useState(0)
  return null
}`
    expect(await lint(code)).toEqual(['react-hooks/rules-of-hooks: 2'])
  })

  it('fails on a suppression that suppresses nothing', async () => {
    const code = `import { useEffect } from 'react'
export function A() {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- nothing to hide
  useEffect(() => {}, [])
  return null
}`
    expect(await lint(code)).toEqual(['directive: 2'])
  })

  it('accepts a suppression that carries its reason', async () => {
    const code = `import { useEffect, useState } from 'react'
export function A({ id }: { id: string }) {
  const [, set] = useState('')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  useEffect(() => { set(id) }, [])
  return null
}`
    expect(await lint(code)).toEqual([])
  })

  // assistive-tech-semantics: a name on a role-less span or div is ignored by screen readers.
  it('refuses aria-label and aria-labelledby on a span or div without a role', async () => {
    const code = `export function A({ n }: { n: number }) {
  return <div><span aria-label={\`\${n} comments\`}>{n}</span><div aria-labelledby="x">y</div></div>
}`
    expect(await lint(code)).toEqual(['a11y/no-generic-aria-label: 2', 'a11y/no-generic-aria-label: 2'])
  })

  it('accepts a name on an element with a role, on other elements, and visually hidden text', async () => {
    const code = `export function A({ n }: { n: number }) {
  return <div role="group" aria-label="Range"><button aria-label="Close">x</button><span>{n}<span className="sr-only"> comments</span></span></div>
}`
    expect(await lint(code)).toEqual([])
  })

  // Test audit F2: tests wait for a condition, never for a fixed time.
  describe('no fixed waits in tests', () => {
    const test = 'src/app/fixture.test.tsx'
    it('refuses flush(n), sleep(n) and a promise around setTimeout', async () => {
      const code = `import { flush } from '../ui/test-utils'
declare const sleep: (ms: number) => Promise<void>
export async function t() {
  await flush(40)
  await sleep(100)
  await new Promise((r) => setTimeout(r, 50))
  await new Promise<void>((resolve) => setTimeout(() => resolve(), 20))
}`
      expect(await lint(code, test)).toEqual(Array(4).fill('test-hygiene/no-fixed-wait: 2'))
    })

    it('accepts flush(), a zero delay, waitFor and timers that are not waits', async () => {
      const code = `import { flush, waitFor } from '../ui/test-utils'
export async function t(done: () => boolean) {
  await flush()
  await flush(0)
  await new Promise((r) => setTimeout(r, 0))
  await waitFor(done, 'the list')
  setTimeout(() => {}, 500)
}`
      expect(await lint(code, test)).toEqual([])
    })

    it('accepts a fixed wait that carries its reason, and app code', async () => {
      const reasoned = `export async function t() {
  // eslint-disable-next-line test-hygiene/no-fixed-wait -- the type-ahead buffer resets after 500 ms
  await new Promise((r) => setTimeout(r, 550))
}`
      expect(await lint(reasoned, test)).toEqual([])
      expect(await lint(`export const pause = () => new Promise((r) => setTimeout(r, 50))`, 'src/lib/pause.ts')).toEqual([])
    })
  })

  // composition-keys: a text field's Enter, Escape, Tab or arrows wait for the input method.
  describe('keys wait for the input method', () => {
    const rule = 'input-method/composition-guard: 2'
    it('refuses an inline handler, a named one, one it calls and a typed hook handler without the guard', async () => {
      const code = `import type { KeyboardEvent } from 'react'
declare const save: () => void
function cancelOn(e: { key: string }) { if (e.key === 'Escape') save() }
export function A() {
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Tab') save() }
  return <div>
    <input onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
    <textarea onKeyDown={onKey} />
    <div contentEditable onKeyDown={(e) => cancelOn(e)} />
  </div>
}
export const useList = () => ({ onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'ArrowDown') save() } })`
      expect(await lint(code)).toEqual(Array(4).fill(rule))
    })

    it('refuses an element around a text field, and a guard after the first key test', async () => {
      const code = `import { composing } from '../lib/composeKey'
import { NumberInput } from '../ui'
declare const save: () => void
export const A = () => <div>
  <form onKeyDown={(e) => { if (e.key === 'Escape') save() }}><label><input /></label></form>
  <div onKeyDown={(e) => { if (e.key === 'Enter') save() }}>{true && <NumberInput />}</div>
  <input onKeyDown={(e) => { if (e.key === 'Escape' && !composing(e)) save() }} />
</div>`
      expect(await lint(code)).toEqual(Array(3).fill(rule))
    })

    it('refuses composingEnter alone when the handler also acts on Escape', async () => {
      const code = `import { composingEnter } from '../lib/composeKey'
declare const save: () => void
export const A = () => <input onKeyDown={(e) => { if (composingEnter(e)) return; if (e.key === 'Enter' || e.key === 'Escape') save() }} />`
      expect(await lint(code)).toEqual([rule])
    })

    it('accepts the guard, composingEnter for Enter alone, and keys outside a text field', async () => {
      const code = `import type { KeyboardEvent } from 'react'
import { composing, composingEnter } from '../lib/composeKey'
declare const save: () => void
export function A() {
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => { if (composing(e)) return; if (e.key === 'Escape') save() }
  const onSlider = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'ArrowUp') save() }
  return <div>
    <input onKeyDown={onKey} />
    <input onKeyDown={(e) => { if (e.key === 'Enter' && !composingEnter(e)) save() }} />
    <input type="range" onKeyDown={onSlider} />
    <input type="checkbox" onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
    <button onKeyDown={(e) => { if (e.key === 'Escape') save() }} />
    <input onKeyDown={(e) => { if (e.key === 'a') save() }} />
  </div>
}`
      expect(await lint(code)).toEqual([])
    })
  })

  // design-system "Buttons": a button is a <Button>, a link drawn as a button a <LinkButton>.
  describe('the kit draws buttons', () => {
    it('refuses an <a> with the ui-btn classes in a screen, in a literal, a template or a condition', async () => {
      const code = `export function A({ on }: { on: boolean }) {
  return <><a className="ui-btn ui-btn--secondary ui-btn--md" href="/">Back</a><a className={\`ui-btn ui-btn--ghost \${on ? 'x' : ''}\`} href="/">Back</a><a className={on ? 'ui-btn ui-btn--primary' : 'underline'} href="/">Go</a></>
}`
      expect(await lint(code)).toEqual(['kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2'])
    })

    it('refuses a <button> with the ui-btn classes, also through a constant of the file', async () => {
      const code = `const SMALL = 'ui-btn ui-btn--sm px-2'
export function A({ on }: { on: boolean }) {
  return <><button type="button" className="ui-btn ui-btn--ghost ui-btn--sm">Go</button><button type="button" className={\`ui-btn ui-btn--sm \${on ? 'ui-btn--primary' : 'ui-btn--ghost'}\`}>Go</button><button type="button" className={\`\${SMALL} ui-btn--primary\`}>Go</button><a className={SMALL} href="/">Go</a></>
}`
      expect(await lint(code)).toEqual(['kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2'])
    })

    it('sees through `as const`, `satisfies` and a non-null `!`', async () => {
      const asConst = `const SMALL = 'ui-btn ui-btn--sm' as const
export function A() { return <button type="button" className={SMALL}>Go</button> }`
      const satisfies = `const SMALL = 'ui-btn ui-btn--sm' satisfies string
export function A() { return <button type="button" className={SMALL}>Go</button> }`
      const nonNull = `const SMALL: string | undefined = 'ui-btn ui-btn--sm'
export function A() { return <button type="button" className={SMALL!}>Go</button> }`
      for (const code of [asConst, satisfies, nonNull]) expect(await lint(code)).toEqual(['kit/no-raw-button-class: 2'])
    })

    it('refuses the classes in a clsx call, as an argument or as an object key', async () => {
      const code = `import clsx from 'clsx'
export function A({ on }: { on: boolean }) {
  return <><button type="button" className={clsx('ui-btn ui-btn--ghost', on && 'text-accent')}>Go</button><button type="button" className={clsx({ 'ui-btn ui-btn--primary': on, underline: !on })}>Go</button><a className={clsx({ ['ui-btn ui-btn--sm']: on })} href="/">Go</a></>
}`
      expect(await lint(code)).toEqual(['kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2', 'kit/no-raw-button-class: 2'])
    })

    it('leaves out the end-to-end encryption screens until their own change', async () => {
      const code = `export function A() { return <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm">Go</button> }`
      expect(await lint(code, 'src/app/UnlockScreen.tsx')).toEqual([])
      expect(await lint(code, 'src/app/encryptionShared.tsx')).toEqual([])
      expect(await lint(code, 'src/app/OtherScreen.tsx')).toEqual(['kit/no-raw-button-class: 2'])
    })

    it('accepts other classes, a constant without them, the kit itself and the phone UI', async () => {
      const screen = `const ROW = 'flex items-center'
export function A({ cls }: { cls: string }) {
  return <><a className="ui-btn-like underline" href="/">Back</a><button type="button" className={ROW}>Go</button><button type="button" className={cls}>Go</button></>
}`
      const raw = `export function A() { return <><a className="ui-btn ui-btn--ghost ui-btn--sm" href="/">Back</a><button type="button" className="ui-btn ui-btn--ghost ui-btn--sm">Go</button></> }`
      expect(await lint(screen)).toEqual([])
      expect(await lint(raw, 'src/ui/Fixture.tsx')).toEqual([])
      expect(await lint(raw, 'src/phone/Fixture.tsx')).toEqual([])
    })
  })

  // wave 2 §11: an inline error is an <ErrorText>.
  describe('the kit draws inline errors', () => {
    it('refuses a <p> or <span role="alert"> in text-danger in a screen', async () => {
      const code = `export function A({ e }: { e: string }) {
  return <><p role="alert" className="mt-1 text-meta text-danger">{e}</p><span className={\`text-danger \${e}\`} role="alert">{e}</span></>
}`
      expect(await lint(code)).toEqual(['kit/no-raw-error-text: 2', 'kit/no-raw-error-text: 2'])
    })

    it('accepts other alerts, other colours and the kit itself', async () => {
      const screen = `export function A({ e }: { e: string }) {
  return <><div role="alert" className="text-danger">{e}</div><p role="alert" className="text-warning">{e}</p><p className="text-danger">{e}</p></>
}`
      const raw = `export function A({ e }: { e: string }) { return <p role="alert" className="text-danger">{e}</p> }`
      expect(await lint(screen)).toEqual([])
      expect(await lint(raw, 'src/ui/Fixture.tsx')).toEqual([])
    })
  })
})
