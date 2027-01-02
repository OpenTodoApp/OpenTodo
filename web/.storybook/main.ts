import type { StorybookConfig } from '@storybook/react-vite'
import type { PluginOption } from 'vite'

// OpenSpec design-language: the design workbench. Dev-only; nothing here reaches
// internal/web/dist (guarded by src/ui/workbench.test.ts).
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  // The Guide (design-guide D1) is MDX that reads its Markdown from ../docs.
  stories: ['../src/**/*.mdx', '../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs'],
  // The sidebar's order.
  storySorts: [{ order: ['Introduction', 'Guide', ['Design system', 'Interface guide', 'Patterns', 'Pattern examples', 'Decisions', 'Proposing a design'], 'Proposals', 'Foundations', 'UI', 'Screens', 'Settings', 'Phone'] }],
  core: { disableTelemetry: true },
  // Reuse vite.config.ts (React, Tailwind) but drop the PWA plugin, so no service
  // worker or manifest gets into the workbench.
  async viteFinal(cfg) {
    const isPwa = (p: PluginOption) =>
      !!p && typeof p === 'object' && 'name' in p && String(p.name).startsWith('vite-plugin-pwa')
    const strip = (list: PluginOption[]): PluginOption[] =>
      list.filter((p) => !isPwa(p)).map((p) => (Array.isArray(p) ? strip(p) : p))
    // The Guide imports docs/*.md (?raw) from outside web/.
    const allow = [...(cfg.server?.fs?.allow ?? []), '..']
    return { ...cfg, plugins: strip(cfg.plugins ?? []), server: { ...cfg.server, fs: { ...cfg.server?.fs, allow } } }
  },
}

export default config
