import { Check, Circle } from 'lucide-react'
import { cn } from 'cn'

export function ActivityStepper({
  steps,
  current,
  terminal = false,
}: {
  steps: string[]
  current: number
  terminal?: boolean
}) {
  return (
    <div className="activity-stepper" data-terminal={terminal} role="list" aria-label="业务进度">
      <span className="sr-only">{steps.join(' → ')}</span>
      {steps.map((step, index) => {
        const complete = !terminal && index < current
        const active = !terminal && index === current
        return (
          <div
            className={cn('activity-step', complete && 'is-complete', active && 'is-active')}
            key={step}
            role="listitem"
            aria-current={active ? 'step' : undefined}
          >
            <span className="activity-step-icon">
              {complete ? <Check size={13} /> : <Circle size={11} />}
            </span>
            <span>{step}</span>
          </div>
        )
      })}
    </div>
  )
}
