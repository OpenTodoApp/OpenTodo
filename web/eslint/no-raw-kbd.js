// A keycap is a <Kbd> (src/ui/Kbd.tsx): the kit keeps the badge, the touch-device
// rule and "Show shortcut hints" in one place, so a screen never writes <kbd> or the
// `ui-kbd` class by hand. Query syntax drawn like a key stays a <code>.
import { strings } from './no-raw-button-class.js'

const RAW = /(^|\s)ui-kbd(\s|$)/

export default {
  meta: {
    type: 'problem',
    docs: { description: 'disallow keycaps drawn by hand outside src/ui' },
    schema: [],
    messages: { raw: 'A keycap drawn by hand: use <Kbd> from src/ui.' },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || node.name.name === 'code') return
        const cls = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className')
        if (node.name.name === 'kbd' || (/^[a-z]/.test(node.name.name) && cls && strings(cls.value).some((s) => RAW.test(s)))) {
          context.report({ node, messageId: 'raw' })
        }
      },
    }
  },
}
