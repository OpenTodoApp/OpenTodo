// A button is the kit's <Button> or <IconButton>, a link drawn as a button a <LinkButton>
// (src/ui/Button.tsx): the kit keeps the variants, sizes, icons, the busy state, the
// `type="button"` default and the external-link convention in one place, so a screen
// never writes the `ui-btn` classes on an element by hand. The option lists the
// elements checked.
const DEFAULT = ['a', 'button']
const KIT = { a: '<LinkButton>', button: '<Button> or <IconButton>' }
const RAW = /(^|\s)ui-btn(\s|--|$)/

// Every string a className expression can produce: literals, template parts, both
// arms of a condition, the parts of a concatenation, a call's arguments and the keys of
// an object among them (`clsx({ 'ui-btn …': on })`), through `as`, `satisfies` and `!`,
// and a constant of the same file that holds one (`const SMALL = 'ui-btn …'`). Out of
// scope: members, `let`, what a helper function returns, `.join` and imported constants.
export function strings(node, resolve, out = [], seen = new Set()) {
  if (!node || seen.has(node)) return out
  seen.add(node)
  const next = (n) => strings(n, resolve, out, seen)
  switch (node.type) {
    case 'Literal': if (typeof node.value === 'string') out.push(node.value); break
    case 'TemplateLiteral': node.quasis.forEach((q) => out.push(q.value.raw)); node.expressions.forEach(next); break
    case 'JSXExpressionContainer': next(node.expression); break
    case 'ConditionalExpression': next(node.consequent); next(node.alternate); break
    case 'LogicalExpression': case 'BinaryExpression': next(node.left); next(node.right); break
    case 'CallExpression': node.arguments.forEach(next); break
    case 'ArrayExpression': node.elements.forEach(next); break
    case 'ObjectExpression': node.properties.forEach((p) => { if (p.type === 'Property') next(p.computed ? p.key : p.key.type === 'Identifier' ? null : p.key) }); break
    case 'TSAsExpression': case 'TSSatisfiesExpression': case 'TSNonNullExpression': next(node.expression); break
    case 'Identifier': if (resolve) next(resolve(node)); break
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
    const source = context.sourceCode
    // The initializer of the `const` an identifier names, when there is exactly one.
    const resolve = (id) => {
      for (let scope = source.getScope(id); scope; scope = scope.upper) {
        const v = scope.set.get(id.name)
        if (!v) continue
        const def = v.defs.length === 1 ? v.defs[0] : null
        return def?.type === 'Variable' && def.parent.kind === 'const' ? def.node.init : null
      }
      return null
    }
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || !tags.has(node.name.name)) return
        const cls = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className')
        if (cls && strings(cls.value, resolve).some((s) => RAW.test(s))) {
          context.report({ node: cls, messageId: 'raw', data: { tag: node.name.name, kit: KIT[node.name.name] } })
        }
      },
    }
  },
}
