// @vitest-environment happy-dom
// Notes shown in place (OpenSpec change note-embeds): the Markdown form, the stored
// form and the `![[` trigger.
import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { EditorState, TextSelection } from 'prosemirror-state'
import { DOMParser as PMDOMParser, DOMSerializer as PMDOMSerializer } from 'prosemirror-model'
import { parseMarkdown as parseRendered } from './markdown'
import { parseMarkdown, renderMarkdown, toModel, updateBody } from './richtext'
import { modelToPm, pmToModel, schema } from './richtextEditor'
import { findSuggest } from './editorSuggest'

describe('note embeds', () => {
  it('reads `![Title](?note=<id>)` alone on a line as an embed when rendered', () => {
    expect(parseRendered('![Kitchen#Budget](?note=n1)')).toEqual([{ t: 'embed', id: 'n1', label: 'Kitchen#Budget' }])
    // In a sentence it stays a link.
    expect(parseRendered('See ![Kitchen](?note=n1) here')[0].t).toBe('p')
  })

  it('keeps an embed and its section through the editor and back to Markdown', () => {
    for (const src of ['![Kitchen](?note=n1)', '![Kitchen#Budget](?note=n1)', 'Before\n\n![C# notes](?note=n2)\n\nAfter']) {
      const doc = modelToPm(parseMarkdown(src))
      expect(renderMarkdown(pmToModel(doc)), src).toBe(src)
    }
    const doc = modelToPm(parseMarkdown('![Kitchen#Budget](?note=n1)'))
    const ref = doc.firstChild!.firstChild!
    expect(ref.type).toBe(schema.nodes.ref)
    expect(ref.attrs.embed).toBe('Budget')
    // "C# notes" is a title, not a section: a space follows its #.
    expect(modelToPm(parseMarkdown('![C# notes](?note=n2)')).firstChild!.firstChild!.attrs.embed).toBe('')
  })

  it('stores the embed in the document so every device shows it', () => {
    const d = new Y.Doc()
    const body = d.getXmlFragment('b:000000000000000:')
    d.transact(() => updateBody(body, parseMarkdown('![Kitchen#Budget](?note=n1)')))
    const runs = toModel(body)[0].runs!
    expect(runs[0].marks.link).toEqual({ href: '?note=n1', embed: 'Budget' })
  })

  it('copies and pastes as an embed', () => {
    const node = schema.nodes.ref.create({ href: '?note=n1', label: 'Kitchen', embed: '' })
    const el = PMDOMSerializer.fromSchema(schema).serializeNode(node) as HTMLElement
    const host = document.createElement('p')
    host.append(el)
    const wrap = document.createElement('div')
    wrap.append(host)
    const back = PMDOMParser.fromSchema(schema).parse(wrap).firstChild!.firstChild!
    expect(back.attrs.embed).toBe('')
  })

  it('opens the picker for an embed on `![[`', () => {
    const at = (text: string) => {
      const doc = schema.nodes.doc.create(null, schema.nodes.paragraph.create(null, schema.text(text)))
      const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1 + text.length) })
      return findSuggest(state, false, true)
    }
    expect(at('![[Kit')).toEqual({ kind: 'link', from: 1, to: 7, query: 'Kit', embed: true })
    expect(at('see ![[Kit')).toMatchObject({ from: 5, embed: true })
    expect(at('[[Kit')).toEqual({ kind: 'link', from: 1, to: 6, query: 'Kit' })
  })
})
