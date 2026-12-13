// Reading a scanned photo (OpenSpec change scan-to-note, D1, D2).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { linesOf, readOnDevice, SCAN_PROMPT } from './scanToNote'

afterEach(() => vi.unstubAllGlobals())

describe('text read on this device', () => {
  it('orders the lines top to bottom, then left to right, and drops empty ones', () => {
    expect(linesOf([
      { rawValue: 'Total 12.40', boundingBox: { top: 90, left: 0 } },
      { rawValue: 'Bakery', boundingBox: { top: 10, left: 0 } },
      { rawValue: ' ', boundingBox: { top: 50, left: 0 } },
      { rawValue: 'Bread 3.20', boundingBox: { top: 40, left: 0 } },
    ])).toEqual(['Bakery', 'Bread 3.20', 'Total 12.40'])
  })
  it('is null where the browser has no text detector, so the assistant can be asked', async () => {
    expect(await readOnDevice(new Blob(['x']), () => null)).toBeNull()
  })
  it('reads the lines with the detector', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ close: () => {} }))
    const lines = await readOnDevice(new Blob(['x']), () => ({ detect: async () => [{ rawValue: 'Milk', boundingBox: { top: 1, left: 1 } }] }))
    expect(lines).toEqual(['Milk'])
  })
})

describe('the assistant', () => {
  it('appends the text to the note, never replacing it', () => {
    expect(SCAN_PROMPT).toContain('append_to_note')
    expect(SCAN_PROMPT).not.toContain('update_note')
  })
})

describe('placing the scan', () => {
  it('puts the photo, then the lines in order, in place of the empty line at the caret', async () => {
    const { placeAfterCaret } = await import('../noteScanCommand')
    const { schema } = await import('../../lib/richtextEditor')
    const { EditorState, TextSelection } = await import('prosemirror-state')
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('Intro')]), schema.node('paragraph')])
    let state = EditorState.create({ doc, schema })
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, doc.content.size - 1)))
    const nodes = [schema.nodes.image.create({ id: 'a1', alt: 'Scan' }), schema.node('paragraph', null, [schema.text('one')]), schema.node('paragraph', null, [schema.text('two')])]
    const out = state.apply(placeAfterCaret(state, nodes)).doc
    expect(out.childCount).toBe(4)
    expect([out.child(0).textContent, out.child(1).type.name, out.child(2).textContent, out.child(3).textContent]).toEqual(['Intro', 'image', 'one', 'two'])
  })
})
