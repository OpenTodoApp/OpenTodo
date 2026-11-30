// A link drawn as a button is a <LinkButton> (src/ui/Button.tsx): the kit keeps the
// variants, sizes, icons and the external-link convention in one place, so a screen
// never writes the `ui-btn` classes on an element by hand. The option lists the
// elements checked: `a` today; raw <button className="ui-btn …"> follow by area.
const DEFAULT = ['a']
const KIT = { a: '<LinkButton>', button: '<Button> or <IconButton>' }
const RAW = /(^|\s)ui-btn(\s|--|$)/

// Every string a className expression can produce: literals, template parts,
// both arms of a condition, and the parts of a concatenation or a call's arguments.
export function strings(node, out = []) {
  if (!node) return out
  switch (node.type) {
    case 'Literal': if (typeof node.value === 'string') out.push(node.value); break
    case 'TemplateLiteral': node.quasis.forEach((q) => out.push(q.value.raw)); node.expressions.forEach((e) => strings(e, out)); break
    case 'JSXExpressionContainer': strings(node.expression, out); break
    case 'ConditionalExpression': strings(node.consequent, out); strings(node.alternate, out); break
    case 'LogicalExpression': case 'BinaryExpression': strings(node.left, out); strings(node.right, out); break
    case 'CallExpression': node.arguments.forEach((a) => strings(a, out)); break
    case 'ArrayExpression': node.elements.forEach((e) => strings(e, out)); break
  }
  return out
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'disallow the ui-btn classes written by hand outside src/ui' },
    schema: [{ type: 'object', properties: { elements: { type: 'array', items: { enum: Object.keys(KIT) } } }, additionalProperties: false }],
    messages: { raw: 'A <{{tag}}> styled with ui-btn by hand: use {{kit}} from src/ui.' },
  },
  create(context) {
    const tags = new Set(context.options[0]?.elements ?? DEFAULT)
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || !tags.has(node.name.name)) return
        const cls = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className')
        if (cls && strings(cls.value).some((s) => RAW.test(s))) {
          context.report({ node: cls, messageId: 'raw', data: { tag: node.name.name, kit: KIT[node.name.name] } })
        }
      },
    }
  },
}
