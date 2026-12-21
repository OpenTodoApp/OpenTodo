// @vitest-environment happy-dom
// A note shown in place (OpenSpec change note-embeds): the whole note or one section,
// muted when out of reach, and never inside itself.
import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../ui/test-utils'
import type { Note } from '../lib/types'

const notes: Record<string, Partial<Note>> = {
  n1: { id: 'n1', title: 'Kitchen', description: '## Budget\n4 × 1250\n## Order\nMeasure then fit' },
  n2: { id: 'n2', title: 'Loop', description: 'Me again:\n\n![Loop](?note=n2)' },
}
vi.mock('../lib/noteLinks', async (orig) => ({
  ...(await orig<typeof import('../lib/noteLinks')>()),
  readableNote: (id: string) => (notes[id] as Note | undefined) ?? null,
  useLinkVersion: () => 0,
}))

const { Markdown } = await import('./Markdown')
// The embed is a lazy chunk: load it before the first render.
await import('./NoteEmbed')

describe('note embeds in rendered Markdown', () => {
  it('shows the whole note under its title', async () => {
    const { container } = await render(<Markdown source="![Kitchen](?note=n1)" />)
    await waitFor(() => container.querySelector('[data-note-embed="n1"] .note-embed__body') !== null)
    expect(container.textContent).toContain('Measure then fit')
    expect(container.textContent).toContain('4 × 1250')
  })

  it('shows one section', async () => {
    const { container } = await render(<Markdown source="![Kitchen#Order](?note=n1)" />)
    await waitFor(() => !!container.querySelector('[data-embed-section]')?.textContent?.includes('Order'))
    expect(container.textContent).toContain('Measure then fit')
    expect(container.textContent).not.toContain('4 × 1250')
  })

  it('reads as its label in the muted tone when the note is out of reach', async () => {
    const { container } = await render(<Markdown source="![Secret](?note=gone)" />)
    await waitFor(() => container.querySelector('[data-embed-state="muted"]')?.textContent === 'Secret')
  })

  it('does not show a note inside itself', async () => {
    const { container } = await render(<Markdown source="![Loop](?note=n2)" />)
    await waitFor(() => container.querySelectorAll('[data-note-embed="n2"]').length === 2)
    expect(container.querySelectorAll('.note-embed__body').length).toBe(1)
  })
})
