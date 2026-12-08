import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { errorMessage } from '../api/client'
import { borrowsApi } from '../api/borrows'
import { InfoHint } from './InfoHint'
import { Button } from './ui/button'
import { Calendar } from './ui/calendar'
import { Field, FieldError, FieldGroup, FieldLabel } from './ui/field'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Spinner } from './ui/spinner'
import { Textarea } from './ui/textarea'

function DateTimeField({ label, date, time, onDateChange, onTimeChange, disabled, error }: { label: string; date: Date | undefined; time: string; onDateChange: (date: Date | undefined) => void; onTimeChange: (time: string) => void; disabled: boolean; error?: string }) {
  const [open, setOpen] = useState(false)
  return <Field data-invalid={!!error}><FieldLabel>{label}</FieldLabel><div className="borrow-date-time"><Popover open={open} onOpenChange={setOpen}><PopoverTrigger render={<Button type="button" variant="outline" disabled={disabled} className="borrow-date-trigger" />}><CalendarDays size={16} />{date ? date.toLocaleDateString('zh-CN') : '选择日期'}</PopoverTrigger><PopoverContent align="start"><Calendar mode="single" selected={date} onSelect={value => { onDateChange(value); setOpen(false) }} /></PopoverContent></Popover><Input aria-label={`${label}时间`} type="time" required value={time} disabled={disabled} onChange={event => onTimeChange(event.target.value)} /></div><FieldError>{error}</FieldError></Field>
}

export function BorrowRequestForm({ itemId, onSuccess, onCancel }: { itemId: number; onSuccess: () => void; onCancel?: () => void }) {
  const [startDate, setStartDate] = useState<Date>()
  const [endDate, setEndDate] = useState<Date>()
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)
  const submit = async () => {
    if (submitting.current) return
    setError(null)
    if (!startDate || !endDate || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) { setError('请填写预计开始和归还的日期与时间。'); return }
    const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), ...startTime.split(':').map(Number) as [number, number])
    const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), ...endTime.split(':').map(Number) as [number, number])
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) { setError('预计归还时间必须晚于预计开始时间。'); return }
    submitting.current = true; setBusy(true)
    try { await borrowsApi.create(itemId, { requested_start_at: start.toISOString(), expected_return_at: end.toISOString(), note: note.trim() || null }); onSuccess() }
    catch (failure) { setError(errorMessage(failure)) }
    finally { submitting.current = false; setBusy(false) }
  }
  return <form className="detail-application-form" onSubmit={event => { event.preventDefault(); void submit() }}><FieldGroup><DateTimeField label="预计开始时间" date={startDate} time={startTime} onDateChange={setStartDate} onTimeChange={setStartTime} disabled={busy} /><DateTimeField label="预计归还时间" date={endDate} time={endTime} onDateChange={setEndDate} onTimeChange={setEndTime} disabled={busy} error={error?.includes('归还') ? error : undefined} /><Field><FieldLabel htmlFor="borrow-note">备注（选填）</FieldLabel><Textarea id="borrow-note" maxLength={300} value={note} disabled={busy} onChange={event => setNote(event.target.value)} /></Field></FieldGroup><div className="detail-dialog-note"><InfoHint text="免费借用，无租金及押金。线下交接由双方协商。" /></div>{error && !error.includes('归还') && <FieldError>{error}</FieldError>}<div className="detail-dialog-actions">{onCancel && <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>取消</Button>}<Button type="submit" disabled={busy}>{busy && <Spinner />}提交申请</Button></div></form>
}
