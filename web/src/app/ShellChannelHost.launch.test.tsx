// @vitest-environment happy-dom
// The `launch` flag of `navigated` when the start view's answer comes after the page has drawn
// (native-today-android 3.2, A): the route's `navigated` is sent again with the new word, so the
// frame keeps, or forgets, its launch picture on the start view just chosen.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { navigate } from './router'
import { render, waitFor } from '../ui/test-utils'
import { ShellChannelGate } from './ShellChannelGate'
import type { ShellChannelMessage } from '../generated/bridge'

const answers: Array<(route: string) => void> = []
vi.mock('./startView', async (actual) => ({
  ...(await actual<typeof import('./startView')>()),
  launchRoute: () => new Promise<string>((resolve) => answers.push(resolve)),
}))

let sent: ShellChannelMessage[] = []
let port: { postMessage: (json: string) => void; onmessage: ((e: { data: string }) => void) | null }

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setMeta('userId', 'u1')
  sent = []
  answers.length = 0
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.17.0', capabilities: ['surfaces', 'frame'], schema: 1 }
  port = { postMessage: (json) => void sent.push(JSON.parse(json) as ShellChannelMessage), onmessage: null }
  window.opentodoShellChannel = port
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete window.opentodoShell
  delete window.opentodoShellChannel
})

it('sends the route again when the start view answers after the page drew, and only if it changes the word', async () => {
  const r = await render(<ShellChannelGate />)
  await waitFor(() => sent.some((m) => m.name === 'ready'), 'ready')
  const navs = () => sent.filter((m) => m.name === 'navigated').map((m) => m.data as { route: string; painted: boolean; launch?: boolean })
  navigate({ view: 'today' } as never)
  await waitFor(() => navs().some((n) => n.route === '/today' && n.painted), 'today painted')
  expect(navs().filter((n) => n.route === '/today').every((n) => n.launch === undefined)).toBe(true)

  const before = navs().length
  answers.at(-1)!('/today')
  await waitFor(() => navs().length > before, 'sent again')
  expect(navs().slice(before)).toEqual([expect.objectContaining({ route: '/today', painted: true, launch: true })])
  await r.unmount()
})
