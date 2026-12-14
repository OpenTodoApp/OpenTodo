// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { DOMParser as PMDOMParser, DOMSerializer as PMDOMSerializer } from 'prosemirror-model'
import { schema } from './richtextEditor'

describe('internal link node (note-links)', () => {
  const parse = (html: string) => {
    const el = document.createElement('div')
    el.innerHTML = html
    return PMDOMParser.fromSchema(schema).parse(el)
  }
  const refs = (doc: ReturnType<typeof parse>) => {
    const out: string[] = []
    doc.descendants((n) => { if (n.type === schema.nodes.ref) out.push(n.attrs.href as string) })
    return out
  }

  it('reads only an in-app address as a link node', () => {
    expect(refs(parse('<p><a data-ref-href="?task=t1" data-ref-label="A">A</a></p>'))).toEqual(['?task=t1'])
    for (const href of ['javascript:alert(1)', 'https://example.org/', '?task=t1&x=1']) {
      const doc = parse(`<p><a data-ref-href="${href}">A</a></p>`)
      expect(refs(doc), href).toEqual([])
      expect(doc.textContent).toBe('A')
    }
  })

  it('never writes another address into the copied HTML', () => {
    const node = schema.nodes.ref.create({ href: 'javascript:alert(1)', label: 'A' })
    const el = PMDOMSerializer.fromSchema(schema).serializeNode(node) as HTMLElement
    expect(el.getAttribute('href')).toBeNull()
    expect(el.getAttribute('data-ref-href')).toBeNull()
    const ok = PMDOMSerializer.fromSchema(schema).serializeNode(schema.nodes.ref.create({ href: '?note=n1', label: 'B' })) as HTMLElement
    expect(ok.getAttribute('href')).toBe('?note=n1')
  })
})
