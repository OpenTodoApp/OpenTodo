// Helpers for the Appearance theme picker (settings-calm D3): under System the Light and
// Dark lists take turns behind a segmented switch, and Your themes opens from a
// "Customize themes…" dialog rather than sitting on the page.
import { click, waitFor } from '../ui/test-utils'

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)

/** The Light or Dark tab of the theme row, when the row shows the switch (System). */
export const sideTab = (side: 'light' | 'dark') =>
  [...document.querySelectorAll<HTMLButtonElement>('[data-theme-side-tabs] [role="radio"]')].find((b) => b.textContent === (side === 'light' ? 'Light' : 'Dark'))

/** Shows one side's list: under System that is a click on its tab; a fixed mode has one list already. */
export async function showSide(side: 'light' | 'dark') {
  await waitFor(() => !!q('[data-theme-side="light"]') || !!q('[data-theme-side="dark"]'), 'a theme list')
  if (!q(`[data-theme-side="${side}"]`) && sideTab(side)) await click(sideTab(side)!)
  await waitFor(() => !!q(`[data-theme-side="${side}"]`), `the ${side} list`)
}

/** Opens Your themes from Customize themes… and waits for its actions. */
export async function openYourThemes() {
  await waitFor(() => !!q('[data-customize-themes]'), 'Customize themes')
  if (!q('[data-theme-new]')) await click(q('[data-customize-themes]')!)
  await waitFor(() => !!q('[data-theme-new]'), 'Your themes')
}
