import { Progress } from './ui/progress'

const flows = {
  trade: ['购买意向', '物品预留', '双方确认'],
  borrow: ['借用申请', '借出交接', '借用期间', '归还确认', '完成'],
  gift: ['领取申请', '物主同意', '交接确认', '完成'],
} as const

export function BusinessProgress({ type, stage, status }: { type: keyof typeof flows; stage: number; status: string }) {
  const steps = flows[type]
  const stopped = status === 'rejected' || status === 'canceled'
  return <div className="business-progress"><div className="business-progress-heading"><span>当前进度</span></div><Progress value={stopped ? 0 : Math.min(100, ((stage + 1) / steps.length) * 100)} aria-label={`${type}进度`} /><div className="business-steps">{steps.map((step, index) => <span className={!stopped && index <= stage ? 'done' : ''} key={step}>{step}</span>)}</div></div>
}
