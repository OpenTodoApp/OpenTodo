// @vitest-environment happy-dom
// GitHub issue #2121: the system's Back from a task page (Android's back gesture, the
// browser's Back) returns to the list where it was scrolled, like the page's own Back.
import { afterEach, expect, it } from 'vitest'
import { openTaskPage, settleTrail, taskTrail } from './taskTrail'

afterEach(() => { document.body.innerHTML = '' })

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

it('a system Back to the list restores its scroll position', async () => {
  history.replaceState(null, '', '/inbox')
  document.body.innerHTML = `<main id="content">${['a', 'b', 'c'].map((id) => `<div data-task-id="${id}">${id}</div>`).join('')}</main>`
  const content = document.getElementById('content')!
  content.scrollTop = 300
  openTaskPage('b')
  expect(location.pathname).toBe('/task/b')
  settleTrail('/task/b')
  expect(taskTrail()?.from).toBe('/inbox')
  // The system's Back: the browser leaves the page by itself, the list renders at the top.
  history.replaceState(null, '', '/inbox')
  content.scrollTop = 0
  settleTrail('/inbox')
  expect(taskTrail()).toBeNull()
  await frame()
  await frame()
  expect(content.scrollTop).toBe(300)
})

it('another page reached from the task page keeps its own position', async () => {
  history.replaceState(null, '', '/inbox')
  document.body.innerHTML = '<main id="content"><div data-task-id="a">a</div></main>'
  const content = document.getElementById('content')!
  content.scrollTop = 120
  openTaskPage('a')
  settleTrail('/task/a')
  history.replaceState(null, '', '/today')
  content.scrollTop = 0
  settleTrail('/today')
  await frame()
  await frame()
  expect(content.scrollTop).toBe(0)
})
