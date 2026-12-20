// @vitest-environment happy-dom
// "Connect an app" (OpenSpec change companion-setup, design D2): the row opens a sheet with the
// server's address as a QR code and as text that copies.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'
import { ConnectAppRow } from './ConnectApp'

afterEach(() => { vi.unstubAllGlobals() })

const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)

describe('ConnectAppRow', () => {
  it('shows the address as a code and copies it', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const { unmount } = await render(<ConnectAppRow address="http://192.168.1.10:8080" />)
    expect(document.querySelector('[data-testid="connect-app-dialog"]')).toBeNull()
    await click(button('Show code')!)
    await waitFor(() => document.querySelector('svg[aria-label="QR code of this server’s address"]') !== null, 'the code')
    expect(document.querySelector('[data-connect-app-address]')!.textContent).toBe('http://192.168.1.10:8080')
    await click(button('Copy')!)
    await waitFor(() => writeText.mock.calls.length === 1, 'the copy')
    expect(writeText).toHaveBeenCalledWith('http://192.168.1.10:8080')
    await waitFor(() => button('Copied') !== undefined, 'Copied')
    await unmount()
  })

  it('takes the address the page was opened at', async () => {
    const { unmount } = await render(<ConnectAppRow />)
    await click(button('Show code')!)
    await waitFor(() => document.querySelector('[data-connect-app-address]') !== null, 'the sheet')
    expect(document.querySelector('[data-connect-app-address]')!.textContent).toBe(window.location.origin)
    await unmount()
  })
})
