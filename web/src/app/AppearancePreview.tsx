// What the Appearance choices do, shown beside them (OpenSpec change settings-see-and-try,
// design D3): a few sample tasks drawn with the real task row, so the mode, theme, accent,
// density, task rows, priority circles and full titles show as they change. The sample is
// the theme preview's (theme-editor D9), never the user's own tasks; its dates are today's.
// It is a picture: nothing in it can be focused or clicked.
import { type ReactNode, useMemo } from 'react'
import { logicalToday } from '../lib/dates'
import { previewData } from './themes/previewData'
import { TaskRow } from './TaskRow'

const noop = () => {}

export function AppearancePreview() {
  const d = useMemo(() => {
    const data = previewData()
    const today = logicalToday()
    const [paint, quote, plan] = data.sections[0].tasks
    const tasks = [
      { ...paint, due: { date: today } },
      { ...quote, due: { date: today, time: '14:00' } },
      plan,
      data.sections[1].tasks[0],
    ]
    return { ...data, tasks }
  }, [])
  return (
    <div aria-hidden="true" inert className="rounded-card border border-soft bg-canvas p-3 shadow-1 @max-[52rem]/preview:border-0 @max-[52rem]/preview:p-0 @max-[52rem]/preview:shadow-none" data-settings-preview="appearance">
      <p className="px-1 pb-2 text-h3 font-semibold text-strong @max-[52rem]/preview:hidden">{d.project.name}</p>
      <ul className="space-y-0.5 rounded-card border border-default bg-surface p-1.5 @max-[52rem]/preview:[&>li:nth-child(n+3)]:hidden">
        {d.tasks.map((task) => (
          <TaskRow key={task.id} task={task} selected={false} showProject={false} onToggle={noop} onOpen={noop} actions={false}
            labels={d.labels.filter((l) => task.labels.includes(l.id))} />
        ))}
      </ul>
    </div>
  )
}

/**
 * A page's rows with its preview (settings-see-and-try D3): beside them, and staying in
 * view, when the page is at least 52 rem wide; otherwise it stays at the top of the page,
 * cut to its first two rows, while the rows scroll under it.
 */
export function SettingsWithPreview({ preview, children }: { preview: ReactNode; children: ReactNode }) {
  return (
    <div className="@container/preview" data-settings-with-preview>
      <div className="flex flex-col gap-6 @min-[52rem]/preview:grid @min-[52rem]/preview:grid-cols-[minmax(0,1fr)_20rem] @min-[52rem]/preview:items-start @min-[52rem]/preview:gap-8">
        <div className="sticky top-0 z-raised -mx-page-gutter bg-canvas px-page-gutter pt-1 pb-3 md:bg-surface @min-[52rem]/preview:top-4 @min-[52rem]/preview:order-2 @min-[52rem]/preview:mx-0 @min-[52rem]/preview:bg-transparent @min-[52rem]/preview:p-0">{preview}</div>
        <div className="min-w-0 space-y-8 @min-[52rem]/preview:order-1">{children}</div>
      </div>
    </div>
  )
}
