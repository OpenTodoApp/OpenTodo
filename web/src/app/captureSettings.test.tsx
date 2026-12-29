// Settings → Capture: where to get the browser extension (share-capture "Extension stores in Settings").
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CaptureView } from './CaptureSettings'

describe('the Browser extension row', () => {
  it('links to both stores in a new tab, at the addresses the guide gives', () => {
    const html = renderToStaticMarkup(<CaptureView code="" copied={null} onCopy={() => {}} />)
    const guide = readFileSync(new URL('../../../docs/capture.md', import.meta.url), 'utf8')
    for (const store of ['chrome', 'firefox']) {
      const link = html.match(new RegExp(`<a[^>]*data-extension-store="${store}"[^>]*>`))?.[0] ?? ''
      expect(link).toContain('target="_blank"')
      const href = link.match(/href="([^"]+)"/)?.[1]
      expect(href).toBeTruthy()
      expect(guide).toContain(`(${href})`)
    }
    expect(html).toContain('href="/help/capture"')
  })
})
