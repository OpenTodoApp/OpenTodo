// @vitest-environment happy-dom
// The workbench's overlay stories as tests (design-workbench-hardening, "Interaction states are
// shown in stories"): each is composed with the preview's annotations and run, so its play
// function asserts the state the workbench shows. Removing a fixture from a story fails the test
// here. The Menu's own story is the fixture of MenuItem.test.tsx.
import { afterEach, describe, expect, it } from 'vitest'
import { storiesOf } from '../storyTest'
import * as overlay from './Overlay.stories'
import * as menu from '../MenuItem.stories'

const { DialogOpen, DialogWithFooter, DialogDangerFooter, DialogSheet, DialogBottom, DialogSide, PopoverOpen, OverlaysSideBySide, MenuOpen } = storiesOf(overlay)
const { Open: ViewMenu, OpenedFromTheTrigger } = storiesOf(menu)

// A story's overlay is portalled into its frame; the next story starts on a clean document.
afterEach(() => { document.body.innerHTML = '' })

describe('Overlay stories', () => {
  it('DialogOpen shows its dialog in the document (play)', async () => {
    await DialogOpen.run()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('the footer stories show a rename dialog and a danger alertdialog (play)', async () => {
    await DialogWithFooter.run()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    document.body.innerHTML = ''
    await DialogDangerFooter.run()
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  })

  it('the placement stories show a sheet, a bottom sheet and a side sheet (play)', async () => {
    for (const [story, placement] of [[DialogSheet, 'sheet'], [DialogBottom, 'bottom'], [DialogSide, 'side']] as const) {
      await story.run()
      expect(document.querySelector(`[data-overlay="dialog"][data-placement="${placement}"]`)).not.toBeNull()
      document.body.innerHTML = ''
    }
  })

  it('PopoverOpen shows its panel (play)', async () => {
    await PopoverOpen.run()
    expect(document.body.textContent).toContain('Placed next to its trigger')
  })

  it('MenuOpen shows its two menu items (play)', async () => {
    await MenuOpen.run()
    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(2)
  })

  it('the Menu story shows its open menu with a checked and a disabled item (play)', async () => {
    await ViewMenu.run()
    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(4)
    expect(document.querySelector('[role="menuitemcheckbox"][aria-checked="true"]')).not.toBeNull()
  })

  it('the Menu story opened from its trigger ends on the third enabled item, focused (play)', async () => {
    await OpenedFromTheTrigger.run()
    expect(document.activeElement?.textContent).toContain('Pin to sidebar')
  })

  it('side by side, each frame holds its own dialog, popover and tooltip, so each takes its frame\'s theme (play)', async () => {
    const canvas = document.body.appendChild(document.createElement('div'))
    await OverlaysSideBySide.run({ canvasElement: canvas })
    const frames = [...canvas.querySelectorAll<HTMLElement>('[data-theme]')]
    expect(frames.map((f) => f.dataset.theme)).toEqual(['light', 'dark'])
    // Nothing of either frame's overlays sits outside the frames, where no theme applies.
    const overlays = document.querySelectorAll('[role="dialog"], [role="tooltip"]')
    expect(overlays).toHaveLength(6)
    for (const overlay of overlays) expect(overlay.closest('[data-theme]')).not.toBeNull()
  })
})
