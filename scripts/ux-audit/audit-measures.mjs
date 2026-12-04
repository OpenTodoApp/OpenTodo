// The interface audit's measurements (OpenSpec change ux-audit-three-widths D3,
// tasks 2.2 to 2.4). Each returns violation records `{rule, element, value, limit}`.
// Page functions read `window.__ux` (installHelpers) and close over nothing else;
// focusWalk and the reduced-motion pass drive the page from Node.

/** Helpers the page functions share, installed once per page. */
export const PAGE_HELPERS = `window.__ux = {
  d(el) {
    if (!el || !el.tagName) return String(el)
    const name = (el.getAttribute('aria-label') || el.getAttribute('data-testid') || (el.textContent || '').trim().replace(/\\s+/g, ' ')).slice(0, 40)
    const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : ''
    return '<' + el.tagName.toLowerCase() + (cls ? '.' + cls : '') + '>' + (name ? ' "' + name + '"' : '')
  },
  shown(el) {
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none') return false
    if (el.closest('[aria-hidden="true"], [inert], [data-touch-exempt]')) return false
    let o = 1
    for (let a = el; a && a !== document.body; a = a.parentElement) o *= Number(getComputedStyle(a).opacity)
    if (o < 0.05) return false
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const acs = getComputedStyle(a)
      if (/(auto|scroll|hidden|clip)/.test(acs.overflowX + acs.overflowY)) {
        const ar = a.getBoundingClientRect()
        if (r.right <= ar.left || r.left >= ar.right || r.bottom <= ar.top || r.top >= ar.bottom) return false
      }
    }
    return true
  },
  targets: 'a[href], button, [role="button"], input:not([type="hidden"]), select, textarea, summary, [role="option"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"]',
}`

export async function installHelpers(page) {
  await page.evaluate(PAGE_HELPERS)
}

// ---------------------------------------------------------------- run in the page
/**
 * M2: rows of chrome above a list page's content (as budget.test.tsx counts them): the page's
 * shown children before its first task, a timeline's grid or a board, and inside the timeline
 * its own rows before the grid (header-diet); then the page header's shown actions besides
 * its title, menus and Help, at most two (`limit[1]`).
 */
export function chromeRows([limit, actionsLimit]) {
  const CONTENT = '[data-task-id], [data-timeline] > [role="grid"], [data-board], [data-sub-projects]'
  const page = document.querySelector('[data-list-page]')
  if (!page || !page.querySelector(CONTENT)) return []
  const out = []
  let n = 0
  let level = page
  while (level) {
    let next = null
    for (const child of level.children) {
      if (child.matches(CONTENT)) { next = null; break }
      if (child.querySelector(CONTENT)) { next = child; break }
      if (getComputedStyle(child).position !== 'absolute' && window.__ux.shown(child)) n++
    }
    level = next?.matches('[data-timeline]') ? next : null
  }
  if (n > limit) out.push({ rule: 'M2', element: '[data-list-page]', value: n, limit })
  const header = page.querySelector('[data-page-header]')
  const actions = header ? [...header.querySelectorAll('[data-page-actions] button, [data-page-actions] a, [data-page-lead] button')]
    .filter((el) => window.__ux.shown(el) && !el.matches('[aria-haspopup="menu"], [data-help-screen]')) : []
  if (actions.length > actionsLimit) out.push({ rule: 'M2', element: '[data-page-header] actions', value: actions.length, limit: actionsLimit })
  return out
}

/** M3: metadata items of a row (rows-v2 D10's line), per visible row. */
export function rowMetaItems(limit) {
  const out = []
  for (const meta of document.querySelectorAll('[data-task-id] [data-row-meta]')) {
    const n = meta.children.length
    if (n > limit && window.__ux.shown(meta)) out.push({ rule: 'M3', element: window.__ux.d(meta.closest('[data-task-id]')), value: n, limit })
  }
  return out.slice(0, 5)
}

/** M4: primary sidebar destinations. */
export function primaryDestinations(limit) {
  const nav = document.querySelector('[data-sidebar-primary]')
  if (!nav) return []
  const n = nav.querySelectorAll('a, button[data-destination]').length
  return n > limit ? [{ rule: 'M4', element: '[data-sidebar-primary]', value: n, limit }] : []
}

/** M6: the page, and every element whose right edge leaves the viewport outside `[data-scroll-x]`. */
export function horizontalOverflow() {
  const out = []
  const vw = innerWidth
  const de = document.scrollingElement || document.documentElement
  if (de.scrollWidth > vw + 1) out.push({ rule: 'M6', element: 'document', value: de.scrollWidth, limit: vw })
  const wide = []
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[data-scroll-x], [aria-hidden="true"], svg')) continue
    const r = el.getBoundingClientRect()
    if (!r.width || r.right <= vw + 1 || r.left >= vw) continue
    if (getComputedStyle(el).position === 'fixed' && r.left >= vw) continue
    // Clipped by an ancestor that hides or scrolls its overflow inside the viewport.
    let clipped = false
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a)
      if (/(hidden|clip|auto|scroll)/.test(cs.overflowX) && a.getBoundingClientRect().right <= vw + 1) { clipped = true; break }
    }
    if (!clipped) wide.push(el)
  }
  // The deepest ones: a parent that sticks out only because its child does is not named.
  for (const el of wide.filter((e) => !wide.some((o) => o !== e && e.contains(o))).slice(0, 5)) {
    out.push({ rule: 'M6', element: window.__ux.d(el), value: Math.round(el.getBoundingClientRect().right), limit: vw })
  }
  return out
}

/**
 * M7: target size. Touch: at least `min` (44) on both sides. Fine pointer: at least
 * 24, or 24 px of space to every other target (the spacing exception as the
 * design-system rule words it, stricter than WCAG 2.2 2.5.8's circle); inline links
 * in running text are exempt.
 */
export function targetSize([min, fine]) {
  const out = []
  const all = [...document.querySelectorAll(window.__ux.targets)].filter((el) => {
    if (el.closest('[role="option"]') && el.getAttribute('role') !== 'option') return false
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') return false
    return window.__ux.shown(el)
  })
  const boxOf = (el) => {
    const t = el.getAttribute('type')
    return (el.tagName === 'INPUT' && (t === 'checkbox' || t === 'radio') ? el.closest('label') ?? el : el).getBoundingClientRect()
  }
  const boxes = all.map(boxOf)
  const seen = new Set()
  all.forEach((el, i) => {
    const r = boxes[i]
    if (r.width + 0.5 >= min && r.height + 0.5 >= min) return
    if (fine) {
      // Spacing exception: at least 24 px of gap to every other target.
      const clear = boxes.every((b, j) => {
        if (j === i || all[j].contains(el) || el.contains(all[j])) return true
        const dx = Math.max(b.left - r.right, r.left - b.right, 0), dy = Math.max(b.top - r.bottom, r.top - b.bottom, 0)
        return Math.max(dx, dy) >= 24
      })
      if (clear) return
    }
    const key = window.__ux.d(el)
    if (seen.has(key)) return
    seen.add(key)
    out.push({ rule: 'M7', element: key, value: `${Math.round(r.width)}×${Math.round(r.height)}`, limit: min })
  })
  return out.slice(0, 15)
}

/** M10: text cut with an ellipsis whose full text is in no accessible name, tooltip or sr-only neighbour. */
export function truncation() {
  const out = []
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim()
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length > 2 || !norm(el.textContent)) continue
    const cs = getComputedStyle(el)
    const clamped = cs.webkitLineClamp && cs.webkitLineClamp !== 'none'
    if (cs.textOverflow !== 'ellipsis' && !clamped) continue
    if (!(el.scrollWidth > el.clientWidth + 1 || (clamped && el.scrollHeight > el.clientHeight + 1))) continue
    if (!window.__ux.shown(el)) continue
    const text = norm(el.textContent)
    const carries = (n) => {
      if (!n || n.nodeType !== 1) return false
      const label = norm(n.getAttribute('aria-label')) + ' ' + norm(n.getAttribute('data-tip')) + ' ' + norm(n.getAttribute('title'))
      if (label.includes(text)) return true
      for (const id of (n.getAttribute('aria-labelledby') || '').split(' ')) if (id && norm(document.getElementById(id)?.textContent).includes(text)) return true
      return false
    }
    let ok = false
    for (let a = el; a && a !== document.body && !ok; a = a.parentElement) ok = carries(a)
    // A control named by its content (no aria-label) is announced with the whole text.
    const control = el.closest('a[href], button, [role="button"], [role="link"], [role="option"], [role="menuitem"], [role="tab"], [role="gridcell"]')
    if (!ok && control && !control.hasAttribute('aria-label') && !control.hasAttribute('aria-labelledby')) ok = norm(control.textContent).includes(text)
    if (!ok) ok = [...(el.parentElement?.children ?? [])].some((s) => s !== el && s.classList.contains('sr-only') && norm(s.textContent).includes(text))
    if (!ok) out.push({ rule: 'M10', element: window.__ux.d(el), value: text.slice(0, 60), limit: 'full text reachable' })
    if (out.length >= 10) break
  }
  return out
}

/**
 * M11: visible interactive controls overlapping by more than 4 px on both axes. Controls
 * in different layers (the page and an open menu, dialog, sheet or list of options) are
 * not compared: a control under an open overlay is covered, not visible (ux-fixes-phone).
 * Nor is a control of the page's fixed chrome (the tab bar, the add button) with one of the
 * content that scrolls under it: scrolling uncovers it (phone-row-controls). A control of
 * a `position: sticky` element counts as such chrome while that element is stuck, that is,
 * held away from its place in the flow (a composer pinned to the bottom of a page over the
 * content before it): scrolling on brings it to its place and uncovers what it covered
 * (phone-task-page-targets). Two pinned controls on each other stay an overlap. The one pair
 * of chrome and content that is compared is the add button and a page's primary action
 * (`.ui-btn--primary`): the screen is measured as it opens, and there the add button must
 * not stand on the action the page is about (phone-fab-clearance). A control is compared by
 * the part of its box a finger can meet: its box cut to every scroll container around it, so
 * a row scrolled half out of its list does not overlap the bar that stands under the list.
 * And content that scrolls under a stuck element of its own pinned layer (a drawer's rows
 * under the drawer's stuck group heading) is content under chrome there too
 * (touch-sidebar-names).
 */
export function overlaps() {
  const out = []
  const LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"], dialog'
  const els = [...document.querySelectorAll(window.__ux.targets)].filter((el) => window.__ux.shown(el))
  // The reachable box: what is left of the control's box inside each scroll container around it.
  const boxes = els.map((el) => {
    let { left, top, right, bottom } = el.getBoundingClientRect()
    // A fixed element is not cut by the scrollers around it.
    for (let n = el; n.parentElement && n.parentElement !== document.body && getComputedStyle(n).position !== 'fixed'; n = n.parentElement) {
      const cs = getComputedStyle(n.parentElement)
      if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) continue
      const c = n.parentElement.getBoundingClientRect()
      left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom)
    }
    return { left, top, right, bottom }
  })
  const layers = els.map((el) => el.closest(LAYER))
  // Stuck: the sticky element is not where it would be in the flow (measured with it static for a moment).
  const stuck = (n) => {
    const at = n.getBoundingClientRect(), was = n.style.position
    n.style.position = 'static'
    const flow = n.getBoundingClientRect()
    n.style.position = was
    return Math.abs(at.top - flow.top) > 1 || Math.abs(at.left - flow.left) > 1
  }
  // The element that pins the control: the nearest fixed or stuck ancestor (or itself), null for content.
  const pins = els.map((el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const position = getComputedStyle(n).position
      if (position === 'fixed' || (position === 'sticky' && stuck(n))) return n
    }
    return null
  })
  const fixed = pins.map((n) => n !== null)
  // i is in a stuck element, and j scrolls under it inside the same pinned layer (or the page).
  const over = (i, j) => fixed[i] && getComputedStyle(pins[i]).position === 'sticky' && !pins[i].contains(els[j]) && (!pins[j] || pins[j].contains(pins[i]))
  const add = els.map((el) => el.matches('[data-add-button]'))
  const primary = els.map((el) => el.matches('.ui-btn--primary'))
  for (let i = 0; i < els.length; i++) {
    for (let j = i + 1; j < els.length; j++) {
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue
      const onAction = (add[i] && primary[j]) || (add[j] && primary[i])
      if (layers[i] !== layers[j] || (fixed[i] !== fixed[j] && !onAction) || over(i, j) || over(j, i)) continue
      const a = boxes[i], b = boxes[j]
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (x > 4 && y > 4) {
        // Only when one is painted over the other at the overlap's centre.
        const hit = document.elementFromPoint(Math.max(a.left, b.left) + x / 2, Math.max(a.top, b.top) + y / 2)
        if (hit && (els[i].contains(hit) || els[j].contains(hit))) out.push({ rule: 'M11', element: `${window.__ux.d(els[i])} × ${window.__ux.d(els[j])}`, value: `${Math.round(x)}×${Math.round(y)}`, limit: 4 })
      }
      if (out.length >= 8) return out
    }
  }
  return out
}

/**
 * M12, installed before load: sums layout-shift entries without recent input, and
 * keeps how much each moved element contributed, so the report names what moved.
 */
export const LAYOUT_SHIFT_INIT = `window.__cls = 0; window.__clsBy = {}; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; window.__cls += e.value; for (const s of e.sources || []) { const n = s.node; const k = n && n.nodeType === 1 ? '<' + n.tagName.toLowerCase() + [...n.classList].slice(0, 2).map((c) => '.' + c).join('') + (n.id ? '#' + n.id : '') + '>' : '#text'; window.__clsBy[k] = (window.__clsBy[k] || 0) + e.value / e.sources.length } } }).observe({ type: 'layout-shift', buffered: true }) } catch {}`
export function layoutShift(limit) {
  const v = Math.round((window.__cls ?? 0) * 1000) / 1000
  const by = Object.entries(window.__clsBy ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k).join(', ')
  return v > limit ? [{ rule: 'M12', element: by || 'page', value: v, limit }] : []
}

/** M15: running animations or transitions that move or scale an element. */
export function movingAnimations() {
  const MOVING = /^(transform|translate|scale|rotate|width|height|top|left|right|bottom|inline-size|block-size|margin|inset)/
  const out = []
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue
    const target = a.effect?.target
    const props = new Set()
    if (a.transitionProperty) props.add(a.transitionProperty)
    for (const k of a.effect?.getKeyframes?.() ?? []) for (const p of Object.keys(k)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) props.add(p)
    const moving = [...props].filter((p) => MOVING.test(p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())))
    if (moving.length && target && target.nodeType === 1) out.push({ rule: 'M15', element: window.__ux.d(target), value: moving.join(', '), limit: 'none under reduced motion' })
  }
  return out.slice(0, 8)
}

/**
 * M15 over a moment (motion-polish D4): from now until motionSeen(), records every
 * transition that starts on a moving property and every running animation that
 * moves, polled each frame, so a short movement that ends before a snapshot is caught.
 */
export function watchMotion() {
  const MOVING = /^(transform|translate|scale|rotate|width|height|top|left|right|bottom|inline-size|block-size|margin|inset)/
  const seen = new Map()
  const note = (el, what) => {
    if (!el || el.nodeType !== 1) return
    const key = `${window.__ux.d(el)}|${what}`
    if (!seen.has(key)) seen.set(key, { rule: 'M15', element: window.__ux.d(el), value: what, limit: 'none under reduced motion' })
  }
  const onRun = (e) => { if (MOVING.test(e.propertyName)) note(e.target, e.propertyName) }
  document.addEventListener('transitionrun', onRun, true)
  let on = true
  const poll = () => {
    if (!on) return
    for (const a of document.getAnimations()) {
      if (a.playState !== 'running') continue
      const props = new Set()
      if (a.transitionProperty) props.add(a.transitionProperty)
      for (const k of a.effect?.getKeyframes?.() ?? []) for (const p of Object.keys(k)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) props.add(p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()))
      const moving = [...props].filter((p) => MOVING.test(p))
      if (moving.length) note(a.effect?.target, moving.join(', '))
    }
    requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
  window.__motionStop = () => { on = false; document.removeEventListener('transitionrun', onRun, true); return [...seen.values()].slice(0, 8) }
}
export function motionSeen() {
  return window.__motionStop ? window.__motionStop() : []
}

// ---------------------------------------------------------------- driven from Node
/**
 * M8: Tab through the page and report focusable elements that, while focused, show
 * no outline or box-shadow (on themselves or the two nearest ancestors) that differs
 * from how they look unfocused.
 */
export async function focusWalk(page, maxSteps = 80, { obscured = false, keep = false } = {}) {
  // `keep`: an open overlay holds the focus it moved in; the walk starts from there, as a person's would.
  await page.evaluate((k) => { if (!k || document.activeElement === document.body) { document.activeElement?.blur?.(); window.scrollTo(0, 0) } }, keep)
  // Transitions off for the walk: a ring fading in reads as its resting look for a frame.
  await page.evaluate(() => {
    const st = document.createElement('style')
    st.id = '__ux-no-transition'
    st.textContent = '*, *::before, *::after { transition: none !important; }'
    document.head.append(st)
  })
  const seen = new Set()
  const out = []
  for (let i = 0; i < maxSteps; i++) {
    await page.keyboard.press('Tab')
    // Two frames: what the app does after a focus move (scrolling it clear of a bar) is drawn.
    if (obscured) await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
    const r = await page.evaluate((checkObscured) => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      // A heading or panel with tabindex="-1" is focused by the page itself (on load, for screen
      // readers), never by Tab; when that lands mid-walk it is not a stop that needs the ring.
      if (el.tabIndex < 0) return null
      const key = el.id || window.__ux.d(el) + ':' + Math.round(el.getBoundingClientRect().top)
      // M17, 2.4.11 Focus not obscured (accessibility-aa D2): the corners and the centre of the
      // focused element (or of the box drawn for a visually hidden one), one of which must hit it.
      let covered = null
      if (checkObscured && window.__ux.shown(el)) {
        let box = el
        while (box.parentElement && box.getBoundingClientRect().width <= 2) box = box.parentElement
        const r = box.getBoundingClientRect()
        // A link wrapped over two lines is two boxes: the centre of each is a point of its own.
        const lines = [...box.getClientRects()].filter((q) => q.width > 1 && q.height > 1)
        const pts = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2], [r.left + r.width / 2, r.top + r.height / 2],
          ...(lines.length > 1 ? lines.map((q) => [q.left + q.width / 2, q.top + q.height / 2]) : [])]
          .filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight)
        const hits = pts.map(([x, y]) => document.elementFromPoint(x, y))
        if (pts.length && !hits.some((h) => h && (box.contains(h) || h.contains(box)))) covered = window.__ux.d(hits.find(Boolean))
      }
      // The element and its two nearest ancestors (a ring drawn by focus-within), focused and not.
      const chain = [el, el.parentElement, el.parentElement?.parentElement].filter((n) => n && n.nodeType === 1)
      // A ring may be drawn on the element's ::after or ::before (a card's stretched link).
      const styles = (n) => [getComputedStyle(n), getComputedStyle(n, '::after'), getComputedStyle(n, '::before')]
      const look = () => chain.flatMap((n) => styles(n).map((cs) => [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow, cs.borderColor, cs.backgroundColor].join('|')))
      const focused = look()
      const ring = chain.some((n) => styles(n).some((cs) => (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none')))
      el.blur()
      const resting = look()
      el.focus({ preventScroll: true })
      const changed = focused.some((v, i) => v !== resting[i])
      return { key, name: window.__ux.d(el), shown: ring && changed, visible: window.__ux.shown(el), covered }
    }, obscured)
    if (!r) continue
    if (seen.has(r.key)) break
    seen.add(r.key)
    if (r.visible && !r.shown) out.push({ rule: 'M8', element: r.name, value: 'no ring', limit: 'token ring' })
    if (r.covered) out.push({ rule: 'M17', element: r.name, value: `focus obscured by ${r.covered}`, limit: 'partly visible' })
  }
  await page.evaluate(() => document.getElementById('__ux-no-transition')?.remove()).catch(() => {})
  await page.keyboard.press('Escape').catch(() => {})
  return out.slice(0, 10)
}

// ---------------------------------------------------------------- accessibility gate (accessibility-aa D2)
/**
 * M18, 1.4.10 Reflow: run at a 320 × 256 CSS px viewport (1280 × 1024 at 400% zoom). The page must
 * not scroll sideways, and no element may scroll sideways inside it outside a listed
 * two-dimensional region (scripts/ux-audit/reflow-exempt.json) or a tab row.
 */
export function reflow(exempt) {
  const out = []
  const vw = innerWidth
  const skip = ['[role="tablist"]', '[aria-hidden="true"]', 'svg', ...exempt].join(', ')
  const de = document.scrollingElement || document.documentElement
  if (de.scrollWidth > vw + 1) out.push({ rule: 'M18', element: 'document', value: de.scrollWidth, limit: vw })
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest(skip)) continue
    const cs = getComputedStyle(el)
    if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && window.__ux.shown(el)) {
      // Name the deepest element that reaches past the scroller's right edge: that is what to fix.
      const right = el.getBoundingClientRect().right
      const wide = [...el.querySelectorAll('*')].filter((c) => !c.closest(skip) && c.getBoundingClientRect().width > 0 && c.getBoundingClientRect().right > right + 1)
      const deepest = wide.filter((c) => !wide.some((o) => o !== c && c.contains(o)))[0]
      out.push({ rule: 'M18', element: window.__ux.d(el), value: `scrolls sideways (${el.scrollWidth} in ${el.clientWidth})${deepest ? `; widest: ${window.__ux.d(deepest)}` : ''}`, limit: vw })
    }
    if (out.length >= 6) break
  }
  return out
}

/**
 * M21, 2.5.8 Target size (minimum), as WCAG words it: a target at least 24 × 24 CSS px, or
 * an undersized one whose 24 px circle (centred on its box) meets no other target and no
 * other undersized target's circle. Links inline in running text are exempt.
 */
export function targetSizeWcag() {
  const out = []
  const all = [...document.querySelectorAll(window.__ux.targets)].filter((el) => {
    if (el.closest('[role="option"]') && el.getAttribute('role') !== 'option') return false
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') return false
    return window.__ux.shown(el)
  })
  const boxOf = (el) => {
    const t = el.getAttribute('type')
    return (el.tagName === 'INPUT' && (t === 'checkbox' || t === 'radio') ? el.closest('label') ?? el : el).getBoundingClientRect()
  }
  // A target under an open menu, sheet or panel is covered, not a target at that moment.
  const targets = all.filter((el) => {
    const r = boxOf(el)
    const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1)
    const hit = document.elementFromPoint(x, y)
    return !!hit && (el.contains(hit) || hit.contains(el) || !!hit.closest('label')?.contains(el))
  })
  all.length = 0
  all.push(...targets)
  const boxes = all.map(boxOf)
  const small = boxes.map((r) => r.width + 0.5 < 24 || r.height + 0.5 < 24)
  const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2]
  // Targets of different layers (the page and an open menu over it) are not compared, as in M11.
  const LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"], dialog'
  const layers = all.map((el) => el.closest(LAYER))
  const seen = new Set()
  all.forEach((el, i) => {
    if (!small[i]) return
    const [cx, cy] = centre(boxes[i])
    const clash = all.findIndex((o, j) => {
      if (j === i || o.contains(el) || el.contains(o) || layers[j] !== layers[i]) return false
      const b = boxes[j]
      const dx = Math.max(b.left - cx, 0, cx - b.right), dy = Math.max(b.top - cy, 0, cy - b.bottom)
      if (Math.hypot(dx, dy) < 12) return true
      if (!small[j]) return false
      const [ox, oy] = centre(b)
      return Math.hypot(ox - cx, oy - cy) < 24
    })
    if (clash < 0) return
    const key = window.__ux.d(el)
    if (seen.has(key)) return
    seen.add(key)
    out.push({ rule: 'M21', element: key, value: `${Math.round(boxes[i].width)}×${Math.round(boxes[i].height)} near ${window.__ux.d(all[clash])}`, limit: 24 })
  })
  return out.slice(0, 15)
}

/** The WCAG 1.4.12 text-spacing styles (the values of the W3C's text spacing bookmarklet). */
export const TEXT_SPACING_CSS = '*:not(svg):not(svg *){line-height:1.5!important;letter-spacing:0.12em!important;word-spacing:0.16em!important}p{margin-bottom:2em!important}'

/**
 * M19, 1.4.12 Text spacing: with TEXT_SPACING_CSS applied, no visible element with hidden
 * overflow cuts its own text vertically. A one-line cut with an ellipsis is M10's concern,
 * and a line clamp shows its full text elsewhere.
 */
export function textSpacingClip() {
  const out = []
  for (const el of document.querySelectorAll('body *')) {
    if (el.classList.contains('sr-only')) continue
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const cs = getComputedStyle(el)
    if (!/(hidden|clip)/.test(cs.overflowY)) continue
    if ((cs.webkitLineClamp && cs.webkitLineClamp !== 'none') || cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') continue
    if (el.closest('[contenteditable="true"], textarea, [aria-hidden="true"]')) continue
    if (el.scrollHeight <= el.clientHeight + 1 || !window.__ux.shown(el)) continue
    out.push({ rule: 'M19', element: window.__ux.d(el), value: `${el.scrollHeight} in ${el.clientHeight}`, limit: 'text not clipped' })
    if (out.length >= 6) break
  }
  return out
}

/**
 * M20, 3.3.8 Accessible authentication: every password, one-time code and recovery field
 * has an `autocomplete` value, and a synthetic paste (the event the system paste or a
 * password manager fires) is not cancelled. `signIn`: a signed-out screen, where every
 * password field is a credential; elsewhere (a third party's API key in Settings) only a
 * field that names itself a credential, by its autocomplete or `data-credential`, is.
 */
export function credentialFields(signIn = true) {
  const out = []
  const sel = signIn ? 'input[type="password"], input[autocomplete~="one-time-code"], input[data-credential]'
    : 'input[autocomplete~="current-password"], input[autocomplete~="one-time-code"], input[data-credential]'
  for (const el of document.querySelectorAll(sel)) {
    if (el.hidden) continue
    const ac = (el.getAttribute('autocomplete') || '').trim()
    if (!ac || ac === 'off' || ac === 'on') out.push({ rule: 'M20', element: window.__ux.d(el), value: `autocomplete="${ac}"`, limit: 'username, current-password, new-password or one-time-code' })
    const data = new DataTransfer()
    data.setData('text/plain', '123456')
    if (!el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))) {
      out.push({ rule: 'M20', element: window.__ux.d(el), value: 'paste cancelled', limit: 'paste allowed' })
    }
  }
  return out
}
