// One choice of the display panel (views-and-display D2): a view's layout and rows, a
// project's layout and the timeline's scale (header-diet). Outside the panel's lazy body,
// so a project page draws its layout choice at once. The shared SegmentedControl
// (design-system-consolidation D5); more than two parts stack each icon over its word.
import { SegmentedControl, type IconName } from '../../ui'

export function DisplayChoice<T extends string>({ label, items, value, labels, icons, attr, onChange }: {
  label: string; items: readonly T[]; value: T; labels: Record<T, string>; icons: Record<T, IconName>; attr: string; onChange: (v: T) => void
}) {
  return (
    <SegmentedControl label={label} value={value} onChange={onChange} optionAttr={attr} {...{ [`data-display-${attr}`]: '' }}
      layout={items.length > 2 ? 'stacked' : 'inline'} className="w-full"
      options={items.map((l) => ({ value: l, label: labels[l], icon: icons[l] }))} />
  )
}
