// An inline error is an <ErrorText> (src/ui/ErrorText.tsx): one element keeps the danger
// colour, the sizes and the alert role together, so a screen never writes
// <p role="alert" className="… text-danger"> by hand.
import { strings } from './no-raw-button-class.js'

export default {
  meta: {
    type: 'problem',
    docs: { description: 'disallow a hand-written inline error outside src/ui' },
    schema: [],
    messages: { raw: 'A <{{tag}} role="alert"> in text-danger by hand: use <ErrorText> from src/ui.' },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || !['p', 'span'].includes(node.name.name)) return
        const attr = (name) => node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)
        const role = attr('role')
        const cls = attr('className')
        if (role?.value?.type === 'Literal' && role.value.value === 'alert' && cls && strings(cls.value).some((s) => /(^|\s)text-danger(\s|$)/.test(s))) {
          context.report({ node, messageId: 'raw', data: { tag: node.name.name } })
        }
      },
    }
  },
}
