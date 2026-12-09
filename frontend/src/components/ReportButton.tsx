import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Flag, MoreHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { InfoHint } from './InfoHint'
import { REPORT_TARGET, reportsApi } from '../api/reports'
import type { ReportTarget } from '../api/reports'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from './ui/alert-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from './ui/drawer'
import { Button } from './ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from './ui/field'
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from './ui/item'
import { Spinner } from './ui/spinner'
import { Textarea } from './ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'

const REPORT_REASONS = ['信息虚假或违规', '欺诈或描述不符', '逾期、损坏或未归还', '不当沟通', '其他']

export function ReportButton({ target, id, subject, menu = false }: {
  target: ReportTarget
  id: number
  subject?: string
  menu?: boolean
}) {
  const fieldId = useId()
  const navigate = useNavigate()
  const [mobile, setMobile] = useState(() => window.innerWidth <= 680)
  const [open, setOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [reason, setReason] = useState(REPORT_REASONS[0])
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<number | null>(null)
  const submitting = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onResize = () => setMobile(window.innerWidth <= 680)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function close() {
    if (submitting.current) return
    if (description.trim() || reason !== REPORT_REASONS[0]) setDiscardOpen(true)
    else setOpen(false)
  }

  async function submit() {
    if (submitting.current || !description.trim()) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      const report = await reportsApi.create(target, id, reason, description.trim())
      setSubmitted(report.id)
      setOpen(false)
      toast.success('举报已提交', {
        toasterId: 'report-feedback',
        action: { label: '查看举报记录', onClick: () => navigate('/my-reports?report=' + report.id) },
      })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const title = REPORT_TARGET[target]
  const fields = (
    <form className="report-v3-form report-v3-public-form" onSubmit={event => { event.preventDefault(); void submit() }}>
      <Item size="sm" variant="muted" className="report-v3-target">
        <ItemMedia variant="icon"><Flag size={16} /></ItemMedia>
        <ItemContent>
          <ItemTitle>{title} #{id}</ItemTitle>
          {subject && <ItemDescription>{subject}</ItemDescription>}
        </ItemContent>
      </Item>
      {target === 'message' && <InfoHint text="举报证据只包含选中的消息。" />}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={fieldId + '-reason'}>举报原因</FieldLabel>
          <Select value={reason} onValueChange={value => setReason(value ?? reason)} disabled={busy}>
            <SelectTrigger id={fieldId + '-reason'} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{REPORT_REASONS.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={fieldId + '-description'}>详细描述</FieldLabel>
          <Textarea id={fieldId + '-description'} required maxLength={2000} value={description} disabled={busy} onChange={event => setDescription(event.target.value)} />
          <span className="report-v3-count">{description.length}/2000</span>
        </Field>
      </FieldGroup>
      {error && <FieldError>{error}</FieldError>}
      <div className="report-v3-form-actions">
        <Button variant="outline" type="button" onClick={close} disabled={busy}>取消</Button>
        <Button type="submit" disabled={busy || !description.trim()}>{busy && <Spinner />}提交举报</Button>
      </div>
    </form>
  )

  return (
    <div className="report-action">
      {submitted ? (
        <p className="report-v3-submitted" role="status">举报已提交。<Link to={'/my-reports?report=' + submitted}>查看处理进度</Link></p>
      ) : menu ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button ref={trigger} variant="ghost" size="icon-sm" aria-label="更多操作" />}>
            <MoreHorizontal size={17} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setOpen(true)}><Flag size={15} />{target === 'message' ? '举报此消息' : '举报' + title}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : <Button ref={trigger} variant="ghost" type="button" onClick={() => setOpen(true)}><Flag size={15} />举报</Button>}

      {mobile ? (
        <Drawer open={open} onOpenChange={next => { if (!next) close() }}>
          <DrawerContent className="report-v3-public-drawer" finalFocus={trigger}>
            <DrawerHeader><DrawerTitle>提交举报</DrawerTitle></DrawerHeader>
            {fields}
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={next => { if (!next) close() }}>
          <DialogContent className="report-v3-modal" showCloseButton={false} finalFocus={trigger}>
            <DialogHeader><DialogTitle>提交举报</DialogTitle></DialogHeader>
            {fields}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃未提交的举报？</AlertDialogTitle>
            <AlertDialogDescription>已填写的举报内容将被清除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续填写</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setReason(REPORT_REASONS[0])
              setDescription('')
              setError(null)
              setDiscardOpen(false)
              setOpen(false)
            }}>放弃举报</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
