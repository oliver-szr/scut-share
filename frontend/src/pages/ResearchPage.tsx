import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../api/client'
import { researchApi } from '../api/research'
import type { SurveyInput } from '../api/research'
import { useAuth } from '../auth/AuthContext'
import { SiteHeader } from '../components/SiteHeader'

const groups = {
  common_categories: [['tools', '工具与维修'], ['books', '教材与书籍'], ['sports', '运动用品'], ['electronics', '数码配件'], ['daily', '生活用品'], ['event', '活动用品']],
  current_channels: [['group_chat', '班群或宿舍群'], ['friends', '直接询问熟人'], ['secondhand', '二手平台'], ['buy_new', '临时购买'], ['none', '没有固定渠道']],
  pain_points: [['slow_response', '等待回应'], ['no_nearby', '找不到附近供给'], ['no_tracking', '状态无法追踪'], ['trust', '责任与信任顾虑'], ['cost', '一次使用也要购买']],
  concerns: [['damage', '损坏责任'], ['overdue', '逾期不还'], ['identity', '身份不清'], ['privacy', '隐私暴露'], ['handover', '交接不方便']],
  desired_features: [['nearby', '附近范围'], ['status', '状态追踪'], ['reminder', '归还提醒'], ['double_confirm', '双方确认'], ['report', '异常反馈'], ['history', '历史记录']],
} as const

const initialForm: SurveyInput = {
  usage_frequency: 'one_or_two', common_categories: [], current_channels: [], pain_points: [],
  willingness: 'depends', concerns: [], preferred_scope: 'dorm', desired_features: [],
  open_comment: null, consent: false,
}

function ChoiceGroup({ title, name, options, values, onChange }: {
  title: string; name: string; options: readonly (readonly [string, string])[]; values: string[]; onChange: (values: string[]) => void
}) {
  return <fieldset className="research-question"><legend>{title}</legend><div className="research-options">{options.map(([value, label]) =>
    <label key={value}><input type="checkbox" name={name} checked={values.includes(value)} onChange={() => onChange(values.includes(value) ? values.filter(item => item !== value) : [...values, value])} />{label}</label>
  )}</div></fieldset>
}

export function ResearchPage() {
  const { state } = useAuth()
  const [form, setForm] = useState<SurveyInput>(initialForm)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)
  useEffect(() => {
    if (state.status !== 'authenticated') return
    const controller = new AbortController(); setLoading(true); setError(null)
    researchApi.mySurvey(controller.signal).then(saved => {
      if (!controller.signal.aborted) setForm({ ...saved, consent: true })
    }).catch(failure => {
      if (!controller.signal.aborted && !(failure instanceof ApiError && failure.status === 404)) setError(errorMessage(failure))
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [state.status])
  const submit = async () => {
    if (submitting.current) return
    const required = [form.common_categories, form.current_channels, form.pain_points, form.concerns, form.desired_features]
    if (required.some(values => values.length === 0)) { setError('请完成全部多选题后再提交。'); return }
    submitting.current = true; setBusy(true); setError(null); setMessage(null)
    try { await researchApi.submit(form); setMessage('问卷已保存。再次提交会更新你的回答，不会重复计数。') }
    catch (failure) { setError(errorMessage(failure)) }
    finally { submitting.current = false; setBusy(false) }
  }
  const multi = (field: keyof typeof groups, title: string) => <ChoiceGroup title={title} name={field} options={groups[field]} values={form[field]} onChange={values => setForm(previous => ({ ...previous, [field]: values }))} />
  return <div className="min-h-screen"><SiteHeader /><main className="page-width research-page">
    <section className="research-hero"><p className="eyebrow">RESEARCH & OPERATIONS</p><h1>把真实需求和借还结果一起收集</h1><p>问卷回答用于校准产品范围；借还页面自动保留申请、交接与归还事件，帮助团队判断流程是否真正完成。</p></section>
    <section className="research-layout" aria-labelledby="survey-title"><div><h2 id="survey-title">校园闲置共享调查问卷</h2><p className="field-hint">每个账号保留一份回答。公开看板只展示汇总数量，不展示个人学号、昵称或文字回答。</p></div>
      {state.status !== 'authenticated' ? <div className="research-login"><h3>登录后填写问卷</h3><p>用账号限制重复提交，并让同一参与者可以修改回答。</p><Link className="primary-link" to="/login">前往登录</Link></div> : <form className="research-form" onSubmit={event => { event.preventDefault(); void submit() }}>
        <fieldset className="research-question"><legend>最近一个月，你临时需要闲置物品的频率</legend><div className="research-options">{[['never', '没有'], ['one_or_two', '1 至 2 次'], ['three_to_five', '3 至 5 次'], ['six_plus', '6 次以上']].map(([value, label]) => <label key={value}><input type="radio" name="frequency" checked={form.usage_frequency === value} onChange={() => setForm(previous => ({ ...previous, usage_frequency: value }))} />{label}</label>)}</div></fieldset>
        {multi('common_categories', '你可能临时需要哪些物品')}
        {multi('current_channels', '现在通常通过什么方式解决')}
        {multi('pain_points', '现有方式最明显的问题')}
        <fieldset className="research-question"><legend>你是否愿意借出低风险物品</legend><div className="research-options">{[['yes', '愿意'], ['depends', '视物品与规则而定'], ['no', '暂不愿意']].map(([value, label]) => <label key={value}><input type="radio" name="willingness" checked={form.willingness === value} onChange={() => setForm(previous => ({ ...previous, willingness: value }))} />{label}</label>)}</div></fieldset>
        {multi('concerns', '借出物品时最担心什么')}
        <fieldset className="research-question"><legend>你更愿意在哪个范围共享</legend><div className="research-options">{[['class', '班级或社团'], ['dorm', '宿舍楼'], ['campus', '同校区']].map(([value, label]) => <label key={value}><input type="radio" name="scope" checked={form.preferred_scope === value} onChange={() => setForm(previous => ({ ...previous, preferred_scope: value }))} />{label}</label>)}</div></fieldset>
        {multi('desired_features', '哪些功能能提升你的使用意愿')}
        <label className="research-comment">补充经历或建议（选填）<textarea maxLength={500} value={form.open_comment ?? ''} onChange={event => setForm(previous => ({ ...previous, open_comment: event.target.value || null }))} /></label>
        <label className="research-consent"><input type="checkbox" checked={form.consent} onChange={event => setForm(previous => ({ ...previous, consent: event.target.checked }))} />同意将回答用于本课程项目的汇总研究，不公开个人身份。</label>
        {loading && <p role="status">正在读取已保存的回答…</p>}{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}
        <button className="form-submit" disabled={busy || loading || !form.consent}>{busy ? '正在保存…' : '保存问卷'}</button>
      </form>}
    </section>
    <section className="operations-section" aria-labelledby="operations-title"><div className="section-heading"><p className="eyebrow">LOW-COST OPERATIONS</p><h2 id="operations-title">免费借还的运营成本方案</h2><p>普通同学之间的借还保持免费，平台不收押金、不抽成，也不托管资金。</p></div>
      <div className="operations-principles"><article><h3>先控制固定成本</h3><p>班级试点使用单体应用、SQLite 和压缩图片。优先使用课程服务器或免费额度，避免提前购买复杂云服务。</p></article><article><h3>把人工投入集中在异常</h3><p>正常借还由双方确认自动推进；管理员只处理举报、逾期和损坏争议，降低日常审核量。</p></article><article><h3>收入与借还费用分离</h3><p>经费来自课程或学院支持、活动合作和透明赞助。商业合作只出现在专题活动，不向普通借还收取服务费。</p></article></div>
      <div className="operations-table"><div className="operations-row heading"><span>阶段</span><span>建议范围</span><span>成本重点</span><span>经费来源</span></div><div className="operations-row"><strong>班级试点</strong><span>10 至 30 人</span><span>本地部署、人工复盘</span><span>课程项目经费</span></div><div className="operations-row"><strong>学院试点</strong><span>100 至 500 人</span><span>域名、备份、通知</span><span>学院支持与活动赞助</span></div><div className="operations-row"><strong>校区扩展</strong><span>按活跃用户逐步扩容</span><span>存储、审核与客服值班</span><span>学校资源与合规合作</span></div></div>
      <div className="cost-formula"><strong>每月运营成本</strong><span>基础服务器与域名</span><span>图片存储和备份</span><span>通知与活动物料</span><span>异常处理投入</span><p>课程阶段先记录实际用量和工时，再决定是否升级服务；不以未经验证的用户规模采购资源。</p></div>
    </section>
  </main></div>
}
