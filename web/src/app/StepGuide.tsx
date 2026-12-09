// A compact 3-step visual guide for Settings pages that need a quick mental model
// (Connected apps, Agent accounts). Lives inside a SettingsSection card without extra borders.

export interface GuideStep {
  title: string
  detail: string
}

export function StepGuide({ title, summary, steps, testId }: {
  title: string
  summary: string
  steps: readonly GuideStep[]
  testId?: string
}) {
  return (
    <div className="space-y-3 py-4" data-testid={testId}>
      <div className="space-y-1">
        <p className="text-body font-medium text-strong">{title}</p>
        <p className="text-meta text-muted">{summary}</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-2.5 sm:flex-col sm:gap-1.5">
            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-hint font-semibold text-on-accent-soft">
              {i + 1}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-meta font-medium text-default">{step.title}</p>
              <p className="text-hint leading-relaxed text-muted">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
