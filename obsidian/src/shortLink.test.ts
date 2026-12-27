// @vitest-environment happy-dom
// The short "OpenTodo" link of a sent line (GitHub issue 3547).
import { describe, expect, it } from 'vitest'
import { linkFields, shortenRendered } from './shortLink'

const URL_ = 'https://todo.example.com/?task=00000000-0000-0000-0000-000000000000'

describe('linkFields', () => {
  it('finds the field and its offsets, http(s) only', () => {
    const line = `- [ ] Call the plumber [opentodo:: ${URL_}]`
    expect(linkFields(line)).toEqual([{ from: 23, to: line.length, url: URL_ }])
    expect(linkFields('- [ ] x [opentodo:: javascript:alert(1)]')).toEqual([])
    expect(linkFields('- [ ] x [opentodo::]')).toEqual([])
  })
})

describe('shortenRendered', () => {
  const render = (html: string) => {
    const el = document.createElement('div')
    el.innerHTML = html
    shortenRendered(el)
    return el
  }

  it('replaces an address Obsidian made into a link', () => {
    const el = render(`<li>Call the plumber [opentodo:: <a href="${URL_}" class="external-link">${URL_}</a>]</li>`)
    expect(el.textContent).toBe('Call the plumber OpenTodo')
    const a = el.querySelector('a')!
    expect(a.getAttribute('href')).toBe(URL_)
    expect(a.title).toBe(URL_)
  })

  it('replaces an address left as text', () => {
    const el = render(`<li>Call [opentodo:: ${URL_}] today</li>`)
    expect(el.textContent).toBe('Call OpenTodo today')
    expect(el.querySelector('a.opentodo-short-link')?.getAttribute('href')).toBe(URL_)
  })

  it('leaves code and other links alone', () => {
    const code = `<code>[opentodo:: ${URL_}]</code>`
    expect(render(code).innerHTML).toBe(code)
    const other = `<p>see <a href="${URL_}">${URL_}</a></p>`
    expect(render(other).innerHTML).toBe(other)
  })
})
