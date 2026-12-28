// Helpers for interaction tests of the shared UI (files opt in with
// `// @vitest-environment happy-dom`): render into a real DOM, fire keys.
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { vi } from 'vitest'
import { trackRoot } from '../test/teardown'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export interface Rendered {
  container: HTMLElement
  rerender: (ui: ReactNode) => Promise<void>
  unmount: () => Promise<void>
}

export async function render(ui: ReactNode): Promise<Rendered> {
  const container = document.createElement('div')
  document.body.append(container)
  let root: Root | null = null
  await act(async () => {
    root = createRoot(container)
    root.render(ui)
  })
  let mounted = true
  const unmount = async () => {
    // Twice is harmless: the shared teardown may have unmounted it already.
    if (!mounted) return
    mounted = false
    untrack()
    await act(async () => root!.unmount())
    container.remove()
  }
  // The shared teardown (test-setup.ts) unmounts whatever a test leaves mounted.
  const untrack = trackRoot(unmount)
  return {
    container,
    rerender: (next) => act(async () => root!.render(next)),
    unmount,
  }
}

export async function key(target: Element | Document, k: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
  })
}

export async function click(el: Element) {
  await act(async () => (el as HTMLElement).click())
}

/** A pointer press (touch or mouse): the tap a touchscreen sends before any key. */
export async function pointer(el: Element) {
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }))
  })
}

export async function type(input: HTMLInputElement | HTMLTextAreaElement, text: string) {
  await act(async () => {
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
    setter.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export const flush = (ms = 0) => act(() => new Promise<void>((r) => setTimeout(r, ms)))

/**
 * Answer fetch for the requests a test expects: `answer` returns the JSON body
 * for a method and path, or undefined for any other request, which falls through
 * to the setup's stub and fails the test (no test reaches the network). Undo with
 * vi.unstubAllGlobals().
 */
export function mockFetch(answer: (method: string, path: string, init?: RequestInit) => unknown): void {
  const fallback = globalThis.fetch
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? 'GET'
    const body = answer(method, new URL(url, 'http://test.invalid').pathname, init)
    if (body === undefined) return fallback(input, init)
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  // Through vi.stubGlobal so vi.unstubAllGlobals() restores the setup's stub.
  vi.stubGlobal('fetch', stub)
}

/** A project's "Public" badge reads its public links (ProjectHeader); none here. */
export const noPublicLinks = (method: string, path: string): unknown =>
  method === 'GET' && path.endsWith('/public-links') ? { links: [] } : undefined

/**
 * Wait until `ok` holds, flushing React and timers between tries, and fail with
 * `what` after `timeout` ms of wall-clock time. Use it instead of a fixed sleep
 * before an assertion: a loaded machine (parallel workers) only makes it slower.
 */
export async function waitFor(ok: () => boolean | Promise<boolean>, what = 'condition', timeout = 10_000): Promise<void> {
  // performance.now(): tests that fake Date (vi.setSystemTime) still time out.
  const end = performance.now() + timeout
  while (!(await ok())) {
    if (performance.now() > end) throw new Error(`waitFor: ${what} did not hold within ${timeout} ms`)
    await flush(10)
  }
}

/** Text as a screen reader reads it (assistive-tech-semantics): aria-hidden parts left out, visually hidden text kept. */
export function spokenText(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** Text as it is shown: visually hidden (sr-only) parts left out. */
export function visibleText(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.sr-only').forEach((n) => n.remove())
  return copy.textContent ?? ''
}

/** The text of a list page without the day page's briefing, which names tasks too (OpenSpec change briefing). */
export function textWithoutBriefing(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('[data-page-briefing]').forEach((n) => n.remove())
  return copy.textContent ?? ''
}

/** The pixel width a `(min-width: …)` media query needs, in px or rem (16 px each); 0 when it has none. */
export function minWidthPx(query: string): number {
  const m = /min-width:\s*([\d.]+)(px|rem)/.exec(query)
  return m ? Number(m[1]) * (m[2] === 'rem' ? 16 : 1) : 0
}
