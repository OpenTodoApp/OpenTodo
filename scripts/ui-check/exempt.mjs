// The focus exemption list (scripts/ux-audit/focus-exempt.json) is a debt list. `max` is the
// number of entries the gate allows: a change that adds an entry must raise `max` in the same
// file, where review sees it, and a change that removes one lowers `max`
// (design-workbench-hardening, "Accessibility gate on stories").

/** The problems with a focus exemption file, as messages; empty when it is well formed and within `max`. */
export function focusExemptProblems(file) {
  const problems = []
  if (!Array.isArray(file?.elements)) problems.push('focus-exempt.json: `elements` must be an array')
  if (!Number.isInteger(file?.max) || file.max < 0) problems.push('focus-exempt.json: `max` must be a whole number, the count of entries the gate allows')
  if (problems.length) return problems
  if (file.elements.length > file.max) {
    problems.push(`focus-exempt.json has ${file.elements.length} entries, above its max of ${file.max}: fix the element, or raise max and say why in reason`)
  }
  return problems
}
