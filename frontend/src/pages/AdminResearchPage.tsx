import { useEffect, useState } from 'react'
import { errorMessage } from '../api/client'
import { researchApi } from '../api/research'
import type { CountItem, ResearchOverview } from '../api/research'
import { useAuth } from '../auth/AuthContext'
import { SiteHeader } from '../components/SiteHeader'

const labels: Record<string, string> = {
  never: '没有', one_or_two: '1 至 2 次', three_to_five: '3 至 5 次', six_plus: '6 次以上',
  yes: '愿意', depends: '视规则而定', no: '不愿意', tools: '工具与维修', books: '教材与书籍',
  sports: '运动用品', electronics: '数码配件', daily: '生活用品', event: '活动用品',
  damage: '损坏责任', overdue: '逾期不还', identity: '身份不清', privacy: '隐私暴露', handover: '交接不方便',
}

function Counts({ title, rows }: { title: string; rows: CountItem[] }) {
  const max = Math.max(1, ...rows.map(row => row.count))
  return <section className="research-counts"><h2>{title}</h2>{rows.length ? rows.map(row => <div className="research-bar" key={row.key}><span>{labels[row.key] ?? row.key}</span><i style={{ width: `${(row.count / max) * 100}%` }} /><strong>{row.count}</strong></div>) : <p className="field-hint">暂无数据</p>}</section>
}

export function AdminResearchPage() {
  const { state } = useAuth()
  const allowed = state.status === 'authenticated' && state.user.is_admin
  const [data, setData] = useState<ResearchOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!allowed) return
    const controller = new AbortController(); setError(null)
    researchApi.overview(controller.signal).then(value => { if (!controller.signal.aborted) setData(value) })
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [allowed])
  const funnel = data?.borrow_funnel
  return <div className="min-h-screen"><SiteHeader /><main className="page-width research-admin"><p className="eyebrow">ADMIN RESEARCH</p><h1>调研与借还流程看板</h1>
    {!allowed ? <p className="form-error" role="alert">仅管理员可以访问。</p> : error ? <p className="form-error" role="alert">{error}</p> : !data ? <p role="status">正在加载研究数据…</p> : <>
      <div className="research-metrics"><article><strong>{data.registered_users}</strong><span>注册用户</span></article><article><strong>{data.survey_responses}</strong><span>有效问卷</span></article><article><strong>{data.borrow_event_count}</strong><span>借还事件</span></article><article><strong>{funnel?.completed ?? 0}</strong><span>完成归还</span></article></div>
      <section className="funnel-section"><h2>借还漏斗</h2><div className="funnel-grid"><div><strong>{funnel?.total_requests}</strong><span>提交申请</span></div><div><strong>{funnel?.approved_or_beyond}</strong><span>物主同意</span></div><div><strong>{funnel?.borrowed_or_beyond}</strong><span>完成交接</span></div><div><strong>{funnel?.completed}</strong><span>完成归还</span></div></div><p>按时完成 {funnel?.on_time_completed} 笔，取消或拒绝 {funnel?.canceled_or_rejected} 笔。旧数据在本功能上线前没有事件明细，但仍计入状态漏斗。</p></section>
      <div className="research-dashboard-grid"><Counts title="临时需求频率" rows={data.usage_frequency} /><Counts title="借出意愿" rows={data.willingness} /><Counts title="常见物品" rows={data.top_categories} /><Counts title="主要顾虑" rows={data.top_concerns} /></div>
    </>}
  </main></div>
}
