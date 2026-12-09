import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, ChevronRight, Circle, Flag, RefreshCw, Shield } from 'lucide-react'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { REPORT_STATUS, REPORT_TARGET, reportsApi } from '../api/reports'
import type { Report, ReportDetail, ReportList, Resolution } from '../api/reports'
import { useAuth } from '../auth/AuthContext'
import { SiteHeader } from '../components/SiteHeader'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../components/ui/alert-dialog'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import { Field, FieldError, FieldLabel } from '../components/ui/field'
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group'
import { ScrollArea } from '../components/ui/scroll-area'
import { Sheet, SheetClose, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '../components/ui/sheet'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import { Textarea } from '../components/ui/textarea'
import { Toaster } from '../components/ui/sonner'

const filters = [
  { value: 'pending', label: '待处理' },
  { value: 'appeals', label: '待复核申诉' },
  { value: 'all', label: '全部' },
] as const

const decisions: Resolution[] = ['handled', 'dismissed']
const evidenceLabels: Record<string, string> = {
  item_id: '物品编号', title: '物品名称', description: '当时描述', mode: '流通方式', owner: '物主',
  record_id: '记录编号', status: '当时状态', note: '申请备注', price_cents_snapshot: '意向价格（分）',
  seller_id: '卖家编号', buyer_id: '买家编号', owner_id: '物主编号', borrower_id: '借用人编号',
  expected_return_at: '预计归还', message_id: '消息编号', conversation_id: '会话编号',
  sender_id: '发送者编号', content: '所举报消息', created_at: '消息时间',
}
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })

function ReportTime({ value }: { value: string }) {
  const date = new Date(value)
  return <time dateTime={value}>{Number.isNaN(date.getTime()) ? value : dateFormat.format(date)}</time>
}

function ReportBadge({ report }: { report: Report }) {
  const status = report.appeal?.status === 'pending' ? '待复核'
    : report.appeal?.status === 'reviewed' ? '已复核' : REPORT_STATUS[report.status]
  return <Badge variant="secondary">{status}</Badge>
}

function ReportEvidence({ report }: { report: ReportDetail }) {
  const evidence = Object.entries(report.evidence).filter(([key, value]) => (
    key in evidenceLabels && value !== null && value !== ''
  ))
  return (
    <Accordion defaultValue={['evidence']}>
      <AccordionItem value="evidence">
        <AccordionTrigger>提交时的关联证据</AccordionTrigger>
        <AccordionContent>
          {evidence.length === 0 ? <p className="text-muted-foreground">暂无关联证据</p> :
            <dl className="report-v3-evidence">
              {evidence.map(([key, value]) => {
                const text = typeof value === 'object' ? (value as { nickname?: string }).nickname : String(value)
                const timestamp = key === 'created_at' || key === 'expected_return_at'
                return text ? <div key={key}><dt>{evidenceLabels[key]}</dt><dd>{timestamp ? <ReportTime value={text} /> : text}</dd></div> : null
              })}
            </dl>}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

function ReportHistory({ report }: { report: ReportDetail }) {
  const reduceMotion = useReducedMotion()
  const { appeal } = report
  return (
    <section className="report-v3-section" aria-label="处理时间线">
      <h3>处理时间线</h3>
      <motion.ol layout={!reduceMotion} className="report-v3-timeline">
        <li><Check aria-hidden="true" /><div><strong>提交举报</strong><ReportTime value={report.created_at} /></div></li>
        <li>
          {report.status === 'pending' ? <Circle aria-hidden="true" /> : <Check aria-hidden="true" />}
          <div>
            <strong>{report.status === 'pending' ? '等待管理员处理' : '初次处理 · ' + REPORT_STATUS[report.status]}</strong>
            {report.resolved_at && <ReportTime value={report.resolved_at} />}
            {report.resolution_note && <p>处理说明：{report.resolution_note}</p>}
          </div>
        </li>
        {appeal && <>
          <li><Check aria-hidden="true" /><div><strong>复核申诉</strong><ReportTime value={appeal.created_at} /><p>{appeal.reason}</p></div></li>
          <li>
            {appeal.status === 'pending' ? <Circle aria-hidden="true" /> : <Check aria-hidden="true" />}
            <div>
              <strong>{appeal.status === 'pending' ? '等待管理员复核' : '复核结果'}</strong>
              {appeal.reviewed_at && <ReportTime value={appeal.reviewed_at} />}
              {appeal.decision && <p>{REPORT_STATUS[appeal.decision]}{appeal.review_note && ' · ' + appeal.review_note}</p>}
            </div>
          </li>
        </>}
      </motion.ol>
    </section>
  )
}

function ReportLoadError({ title, error, retry }: { title: string; error: string; retry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{error}<Button variant="outline" size="sm" onClick={retry}>重试</Button></AlertDescription>
    </Alert>
  )
}

export function ReportsPage({ admin = false }: { admin?: boolean }) {
  const { state } = useAuth()
  const allowed = !admin || state.user?.is_admin === true
  const [params, setParams] = useSearchParams()
  const rawId = params.get('report')
  const selectedId = rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId)) ? Number(rawId) : null
  const [filter, setFilter] = useState<(typeof filters)[number]['value']>(admin ? 'pending' : 'all')
  const [page, setPage] = useState(1)
  const [list, setList] = useState<ReportList | null>(null)
  const [detail, setDetail] = useState<ReportDetail | null>(null)
  const [listRevision, setListRevision] = useState(0)
  const [detailRevision, setDetailRevision] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [decision, setDecision] = useState<Resolution>('handled')
  const [appealOpen, setAppealOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [discardAction, setDiscardAction] = useState<(() => void) | null>(null)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const submitting = useRef(false)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const refreshButton = useRef<HTMLButtonElement | null>(null)
  const mobileBack = useRef<HTMLButtonElement | null>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (!allowed) return
    const controller = new AbortController()
    setListLoading(true)
    setListError(null)
    reportsApi.list(admin, filter, page, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, Math.ceil(result.total / result.page_size))
        if (result.page > lastPage) setPage(lastPage)
        else setList(result)
      })
      .catch(failure => { if (!controller.signal.aborted) setListError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setListLoading(false) })
    return () => controller.abort()
  }, [admin, allowed, filter, page, listRevision])

  useEffect(() => {
    if (!allowed || selectedId === null) return
    const controller = new AbortController()
    setDetailError(null)
    reportsApi.detail(admin, selectedId, controller.signal)
      .then(result => { if (!controller.signal.aborted) setDetail(result) })
      .catch(failure => { if (!controller.signal.aborted) setDetailError(errorMessage(failure)) })
    return () => controller.abort()
  }, [admin, allowed, selectedId, detailRevision])

  useEffect(() => {
    setNote('')
    setDecision('handled')
    setSubmitError(null)
    setAppealOpen(false)
    setConfirmOpen(false)
    if (admin && selectedId !== null && window.innerWidth <= 760) mobileBack.current?.focus()
  }, [admin, selectedId])

  const active = detail?.id === selectedId ? detail : null
  const reviewing = active?.appeal?.status === 'pending'
  const actionTitle = reviewing ? '提交复核结论' : '提交处理结论'
  const draftDirty = !!note.trim() || (admin && decision !== 'handled')

  function withoutDraft(action: () => void) {
    if (submitting.current) return
    if (draftDirty) setDiscardAction(() => action)
    else action()
  }

  function selectReport(id: number | null) {
    if (id === selectedId) return
    setDetail(null)
    setDetailError(null)
    setParams(current => {
      const next = new URLSearchParams(current)
      if (id === null) next.delete('report')
      else next.set('report', String(id))
      return next
    }, { replace: id === null })
  }

  function closeDetail() {
    withoutDraft(() => {
      selectReport(null)
      requestAnimationFrame(() => (returnFocus.current?.isConnected ? returnFocus.current : refreshButton.current)?.focus())
    })
  }

  function refresh() {
    if (submitting.current) return
    setListRevision(value => value + 1)
    if (selectedId !== null) setDetailRevision(value => value + 1)
  }

  async function submit() {
    if (!active || submitting.current || !note.trim()) return
    submitting.current = true
    setBusy(true)
    setSubmitError(null)
    try {
      const result = admin
        ? await reportsApi.resolve(active.id, decision, note.trim(), reviewing)
        : await reportsApi.appeal(active.id, note.trim())
      setDetail({ ...active, ...result })
      setListRevision(value => value + 1)
      setNote('')
      setDecision('handled')
      setAppealOpen(false)
      setConfirmOpen(false)
      toast.success(admin ? reviewing ? '复核结论已记录' : '处理结论已记录' : '复核申诉已提交')
    } catch (failure) {
      setSubmitError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const detailBody = detailError ? (
    <ReportLoadError title="举报详情加载失败" error={detailError} retry={() => {
      setDetailError(null)
      setDetailRevision(value => value + 1)
    }} />
  ) : active ? (
    <motion.div
      key={active.id}
      className="report-v3-detail-body"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <section className="report-v3-section" aria-label="举报描述">
        <h3>举报描述</h3>
        <p>{active.description}</p>
      </section>
      <ReportEvidence report={active} />
      <ReportHistory report={active} />
    </motion.div>
  ) : <div role="status" aria-label="正在加载举报详情"><Skeleton className="h-32 w-full" /></div>

  const summary = active && (
    <div className="report-v3-summary">
      <p>{REPORT_TARGET[active.target_type]} #{active.target_id} · {active.reason}</p>
      <div><ReportBadge report={active} /><ReportTime value={active.created_at} /></div>
    </div>
  )
  const showAdminForm = admin && active && (active.status === 'pending' || reviewing)
  const canAppeal = active && active.status !== 'pending' && !active.appeal
  const adminForm = showAdminForm && (
    <form className="report-v3-form" onSubmit={event => { event.preventDefault(); setSubmitError(null); setConfirmOpen(true) }}>
      <Field>
        <FieldLabel id="report-decision">处理结论</FieldLabel>
        <RadioGroup aria-labelledby="report-decision" value={decision} disabled={busy} onValueChange={value => setDecision(value as Resolution)}>
          {decisions.map(value => (
            <label className="report-v3-choice" key={value}>
              <RadioGroupItem value={value} />{REPORT_STATUS[value]}
            </label>
          ))}
        </RadioGroup>
      </Field>
      <Field>
        <FieldLabel htmlFor="report-note">{reviewing ? '复核说明' : '处理说明'}</FieldLabel>
        <Textarea id="report-note" required maxLength={1000} disabled={busy} value={note} onChange={event => setNote(event.target.value)} />
        <span className="report-v3-count">{note.length}/1000</span>
      </Field>
      <Button type="submit" disabled={busy || !note.trim()}>{actionTitle}</Button>
    </form>
  )

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="page-width report-v3">
        <div className="report-v3-heading" data-detail-open={admin && selectedId !== null}>
          <h1>{admin ? '举报管理' : '我的举报与申诉'}</h1>
          {allowed && <Button ref={refreshButton} variant="ghost" disabled={listLoading || busy} onClick={refresh}><RefreshCw />刷新记录</Button>}
        </div>
        {!allowed ? (
          <Alert variant="destructive">
            <Shield /><AlertTitle>仅管理员可以访问</AlertTitle>
            <AlertDescription><Link to="/profile">返回个人中心</Link></AlertDescription>
          </Alert>
        ) : (
          <div className={admin ? 'report-v3-workspace' : undefined} data-detail-open={admin && selectedId !== null}>
            <section className="report-v3-queue" aria-label="举报列表">
              {admin && (
                <Tabs value={filter} onValueChange={next => {
                  if (next === filter) return
                  withoutDraft(() => {
                    selectReport(null)
                    setFilter(next)
                    setPage(1)
                    setList(null)
                    setListError(null)
                  })
                }}>
                  <TabsList aria-label="举报队列">
                    {filters.map(item => <TabsTrigger key={item.value} value={item.value} disabled={busy}>{item.label}</TabsTrigger>)}
                  </TabsList>
                </Tabs>
              )}
              {listError && <ReportLoadError title="举报列表加载失败" error={listError} retry={() => setListRevision(value => value + 1)} />}
              {!list && !listError && <div role="status" aria-label="正在加载举报列表" className="grid gap-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}
              {list?.reports.length === 0 && !listError && (
                <Empty className="report-v3-empty"><EmptyHeader><EmptyMedia variant="icon"><Flag /></EmptyMedia><EmptyTitle>暂无举报记录</EmptyTitle></EmptyHeader></Empty>
              )}
              {!!list?.reports.length && (
                <ScrollArea className={admin ? 'report-v3-queue-scroll' : undefined}>
                  <Highlight controlledItems value={selectedId === null ? '' : String(selectedId)} className="report-v3-queue-highlight">
                    {list.reports.map(row => (
                      <HighlightItem key={row.id} value={String(row.id)}>
                        <button
                          type="button"
                          className="report-v3-record"
                          aria-current={selectedId === row.id ? 'true' : undefined}
                          disabled={busy}
                          onClick={event => {
                            const trigger = event.currentTarget
                            withoutDraft(() => { returnFocus.current = trigger; selectReport(row.id) })
                          }}
                        >
                          <span className="report-v3-record-icon"><Flag size={18} /></span>
                          <span className="report-v3-record-text">
                            <strong>{REPORT_TARGET[row.target_type]} #{row.target_id}</strong>
                            <span>{row.reason}</span>
                            <ReportTime value={row.created_at} />
                          </span>
                          <ReportBadge report={row} />
                          <span className="report-v3-record-action">{admin ? <ChevronRight size={17} aria-hidden="true" /> : '查看详情'}</span>
                        </button>
                      </HighlightItem>
                    ))}
                  </Highlight>
                </ScrollArea>
              )}
              {list && list.total > list.page_size && (
                <nav className="report-v3-pagination" aria-label="举报分页">
                  <Button variant="outline" size="sm" disabled={page === 1 || listLoading || busy} onClick={() => {
                    setList(null)
                    setPage(current => current - 1)
                  }}>上一页</Button>
                  <span>{page} / {Math.ceil(list.total / list.page_size)}</span>
                  <Button variant="outline" size="sm" disabled={page * list.page_size >= list.total || listLoading || busy} onClick={() => {
                    setList(null)
                    setPage(current => current + 1)
                  }}>下一页</Button>
                </nav>
              )}
            </section>
            {admin ? (
              <Card className="report-v3-admin-detail" aria-label="举报详情">
                {selectedId === null ? (
                  <Empty className="report-v3-empty"><EmptyHeader><EmptyMedia variant="icon"><Shield /></EmptyMedia><EmptyTitle>请选择一条举报</EmptyTitle></EmptyHeader></Empty>
                ) : <>
                  <CardHeader>
                    <Button ref={mobileBack} className="report-v3-mobile-back" variant="ghost" onClick={closeDetail} disabled={busy}><ArrowLeft />返回队列</Button>
                    <CardTitle>举报 #{selectedId}</CardTitle>
                    {summary}
                  </CardHeader>
                  <CardContent>{detailBody}{adminForm}</CardContent>
                </>}
              </Card>
            ) : (
              <Sheet open={selectedId !== null} onOpenChange={open => { if (!open) closeDetail() }}>
                <SheetContent className="report-v3-sheet" showCloseButton={false} finalFocus={() => returnFocus.current?.isConnected ? returnFocus.current : refreshButton.current}>
                  <SheetHeader className="report-v3-sheet-header">
                    <SheetTitle>举报 #{selectedId}</SheetTitle>
                    {summary}
                    <SheetClose render={<Button variant="ghost" size="sm" disabled={busy} />}>关闭详情</SheetClose>
                  </SheetHeader>
                  <ScrollArea className="report-v3-sheet-scroll">{detailBody}</ScrollArea>
                  {canAppeal && (
                    <SheetFooter className="report-v3-sheet-footer">
                      <Button onClick={() => { setSubmitError(null); setAppealOpen(true) }}>提交复核申诉</Button>
                    </SheetFooter>
                  )}
                </SheetContent>
              </Sheet>
            )}
          </div>
        )}
      </main>
      <Dialog open={appealOpen} onOpenChange={open => { if (!submitting.current) setAppealOpen(open) }}>
        <DialogContent className="report-v3-modal" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>提交复核申诉</DialogTitle>
            <DialogDescription>原处理结论：{active && REPORT_STATUS[active.status]}。每条举报可申诉一次。</DialogDescription>
          </DialogHeader>
          {active?.resolution_note && <p className="report-v3-note">{active.resolution_note}</p>}
          <form className="report-v3-form" onSubmit={event => { event.preventDefault(); void submit() }}>
            <Field>
              <FieldLabel htmlFor="report-appeal">申诉说明</FieldLabel>
              <Textarea id="report-appeal" required maxLength={1000} disabled={busy} value={note} onChange={event => setNote(event.target.value)} />
              <span className="report-v3-count">{note.length}/1000</span>
            </Field>
            {submitError && <FieldError>{submitError}</FieldError>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setAppealOpen(false)}>取消</Button>
              <Button type="submit" disabled={busy || !note.trim()}>{busy && <Spinner />}提交申诉</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmOpen} onOpenChange={open => { if (!submitting.current) setConfirmOpen(open) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{actionTitle}</AlertDialogTitle>
            <AlertDialogDescription>确认将举报 #{selectedId} 的结论记录为「{REPORT_STATUS[decision]}」？</AlertDialogDescription>
          </AlertDialogHeader>
          {submitError && <FieldError>{submitError}</FieldError>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void submit()}>{busy && <Spinner />}确认提交</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={discardAction !== null} onOpenChange={open => { if (!open) setDiscardAction(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃未提交的说明？</AlertDialogTitle>
            <AlertDialogDescription>本次填写的内容将被清除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续填写</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              discardAction?.()
              setDiscardAction(null)
            }}>放弃并离开</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Toaster position="top-center" richColors />
    </div>
  )
}
