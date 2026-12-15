import type { Decorator, Preview } from '@storybook/react-vite'
import { type ReactNode, useState } from 'react'
import '../src/index.css'
import { OverlayRootContext } from '../src/ui/overlay/overlayRoot'
import { applyLanguagePreference, currentLanguage } from '../src/lib/i18n'
import { SHIPPED } from '../src/locales'
import { directionOf } from '../src/lib/direction'
import { freezeDate } from '../src/app/stories/clock'
import a11yRules from './a11y-rules.json'

// Clock: frozen before any story module loads, and again before every story, at
// 2026-10-14 12:00 local time (FROZEN_ISO, the day the fixtures assume), so no story
// changes with the date it is rendered on. Date.now does not advance: measure elapsed
// time with performance.now().
freezeDate()
const withFrozenClock = () => { freezeDate() }

// Theme: light and dark set data-theme on the story root; side-by-side renders the
// story twice, one per theme (tokens also apply to [data-theme] subtrees).
// Width: Storybook's viewport (the toolbar's Phone 375 or Desktop 1280), which resizes the
// iframe itself, so a breakpoint in the story lays out as the visual gate captures it
// (design-workbench-hardening D1). The frame does not limit the width.
// One frame per theme. Its overlays (dialogs, popovers, tooltips) portal into the frame, not the
// document body, so an overlay opened from the dark frame takes the dark theme in side-by-side
// mode (design-workbench-hardening D2). The app provides no root, so it portals to the body.
// The story renders once the frame exists (the ref sets state before the first paint), so an
// overlay that starts open never mounts in the body first and then moves into the frame.
function ThemeFrame({ theme, children }: { theme: 'light' | 'dark'; children: ReactNode }) {
  const [root, setRoot] = useState<HTMLElement | null>(null)
  return (
    <div ref={setRoot} data-theme={theme} className="bg-canvas text-default p-4">
      {root && <OverlayRootContext.Provider value={root}>{children}</OverlayRootContext.Provider>}
    </div>
  )
}

const withTheme: Decorator = (Story, ctx) => {
  const theme = (ctx.globals.theme as string) ?? 'light'
  const frame = (t: 'light' | 'dark') => (
    <ThemeFrame theme={t}>
      <Story />
    </ThemeFrame>
  )
  if (theme === 'side-by-side') {
    return (
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {frame('light')}
        {frame('dark')}
      </div>
    )
  }
  document.documentElement.setAttribute('data-theme', theme)
  return frame(theme as 'light' | 'dark')
}

// Language (app-localization D11): loads the catalog through the app's own loader
// before the story renders and sets lang on the document. English is the default,
// so the a11y gate and the visual baselines are unchanged.
const withLanguage = async ({ globals }: { globals: Record<string, unknown> }) => {
  const code = String(globals.locale ?? 'en')
  if (code === currentLanguage()) return
  await applyLanguagePreference(code === 'en' ? 'system' : code).catch(() => undefined)
}

// Direction (arabic-rtl D7): the language's, or `parameters.direction` for a story that
// shows the right-to-left layout with any catalog. Set on every render, so a left-to-right
// story after a right-to-left one is left to right again.
const withDirection: Decorator = (Story, ctx) => {
  const dir = (ctx.parameters.direction as 'ltr' | 'rtl' | undefined) ?? directionOf(currentLanguage())
  if (document.documentElement.dir !== dir) document.documentElement.dir = dir
  return <Story />
}

const preview: Preview = {
  decorators: [withTheme, withDirection],
  loaders: [withFrozenClock, withLanguage],
  globalTypes: {
    theme: {
      description: 'Colour theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
          { value: 'side-by-side', title: 'Side by side' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: 'Interface language',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: SHIPPED.map((l) => ({ value: l.code, title: l.name })),
        dynamicTitle: true,
      },
    },
  },
  // The viewport is Storybook's: the toolbar's viewport menu lists these two, and the visual
  // gate selects them by key (`viewport:phone`, `viewport:desktop` in the story URL).
  initialGlobals: { theme: 'light', viewport: { value: 'desktop', isRotated: false }, locale: 'en' },
  // Every story page gets a props table (addon-docs); the sections are listed first, in this order.
  // Storybook reads storySort from this file's text, so the order stays inline here;
  // src/ui/workbench.test.ts reads it back and fails on a story outside these sections.
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    options: {
      storySort: { order: ['Introduction', 'Guide', ['Design system', 'Interface guide', 'Patterns', 'Pattern examples', 'Decisions', 'Proposing a design'], 'Proposals', 'Foundations', 'UI', 'Screens', 'Settings', 'Phone'] },
    },
    viewport: {
      options: {
        phone: { name: 'Phone 375', styles: { width: '375px', height: '800px' }, type: 'mobile' },
        desktop: { name: 'Desktop 1280', styles: { width: '1280px', height: '800px' }, type: 'desktop' },
      },
    },
    // The same WCAG tags the CI gate runs (a11y-rules.json), so the panel and the gate agree.
    a11y: { test: 'error', options: { runOnly: a11yRules.tags } },
  },
}

export default preview
