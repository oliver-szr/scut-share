import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { reportsApi } from '../api/reports'
import type { ReportTarget } from '../api/reports'
import { InfoHint } from './InfoHint'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'

export function ReportButton({ target, id }: { target: ReportTarget; id: number }) {
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('信息虚假或违规')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<number | null>(null)
  const submitting = useRef(false)
  const submit = async () => {
    if (submitting.current || !description.trim()) return
    submitting.current = true; setBusy(true); setError(null)
    try { const report = await reportsApi.create(target, id, reason, description.trim()); setSubmitted(report.id); setOpen(false) }
    catch (failure) { setError(errorMessage(failure)) }
    finally { submitting.current = false; setBusy(false) }
  }
  return <div className="report-action">
    {submitted ? <p className="field-hint" role="status">举报已提交。<Link to={`/my-reports?report=${submitted}`}>查看处理进度</Link></p>
      : <Button variant="ghost" type="button" onClick={() => setOpen(true)}>举报</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="report-dialog"><DialogTitle>提交举报</DialogTitle><form className="report-form" onSubmit={event => { event.preventDefault(); void submit() }}>
      <label htmlFor={`${fieldId}-reason`}>举报原因</label><Select value={reason} onValueChange={value => setReason(value ?? reason)} disabled={busy}><SelectTrigger id={`${fieldId}-reason`}><SelectValue /></SelectTrigger><SelectContent>{['信息虚假或违规', '欺诈或描述不符', '逾期、损坏或未归还', '不当沟通', '其他'].map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>
      <label htmlFor={`${fieldId}-description`}>详细描述</label><Textarea id={`${fieldId}-description`} required maxLength={2000} value={description} disabled={busy} onChange={event => setDescription(event.target.value)} />
      {target === 'message' && <InfoHint text="举报证据仅包含选中的这一条消息。" />}
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button type="submit" disabled={busy || !description.trim()}>{busy ? '正在提交…' : '提交举报'}</Button>
    </form></DialogContent></Dialog>
  </div>
}
