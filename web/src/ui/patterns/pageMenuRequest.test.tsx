// @vitest-environment happy-dom
// A native list's More options (OpenSpec change native-list-menus D1): the page's header
// opens its menu, the page's own or else the overflow, once per request.
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { requestPageMenu, usePageMenuRequest } from '../../lib/surfaceRequests'
import { Menu } from '../overlay/Menu'
import { MenuItem } from '../Menu'
import { render, waitFor } from '../test-utils'
import { PageActions } from './PageHeader'

let pending: number | null = null
function Probe() {
  pending = usePageMenuRequest()
  return null
}

const print = <MenuItem label="Print…" onSelect={() => {}} />

describe('the page menu asked by a native list', () => {
  it('opens the overflow menu and takes the request', async () => {
    const r = await render(<><Probe /><PageActions overflow={print} /></>)
    await act(async () => { requestPageMenu() })
    await waitFor(() => r.container.querySelector('button[aria-label="More actions"]')?.getAttribute('aria-expanded') === 'true', 'the menu open')
    expect(pending).toBeNull()
    await r.unmount()
  })

  it('opens the page\'s own menu where it has one', async () => {
    const own = <Menu kind="menu" label="Inbox menu" trigger="•••">{print}</Menu>
    const r = await render(<PageActions menu={own} />)
    await act(async () => { requestPageMenu() })
    await waitFor(() => r.container.querySelector('button[aria-label="Inbox menu"]')?.getAttribute('aria-expanded') === 'true', 'the menu open')
    await r.unmount()
  })
})
