import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClockAlert,
  Clock3,
  RefreshCw,
  Repeat2,
} from 'lucide-react'
import { errorMessage } from '../api/client'
import { imageUrl } from '../api/items'
import { BORROW_STATUS_LABELS, borrowsApi } from '../api/borrows'
import type { Borrow, BorrowAction, BorrowList, BorrowRole } from '../api/borrows'
import { ActivityStepper } from '../components/ActivityStepper'
import { ContactButton } from '../components/ContactButton'
import { ReportButton } from '../components/ReportButton'
import { SiteHeader } from '../components/SiteHeader'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../components/ui/collapsible'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '../components/ui/pagination'
import { Progress } from '../components/ui/progress'
import { Separator } from '../components/ui/separator'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import type { ActivityViewProps } from './WorkbenchPage'

const borrowSteps = ['借用申请', '借出交接', '借用中', '归还确认', '完成']

type ConfirmAction = {
  borrow: Borrow
  action: BorrowAction
  title: string
  description: string
  label: string
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN')
}

function stepFor(borrow: Borrow) {
  if (borrow.status === 'completed') return 4
  if (borrow.status === 'return_pending') return 3
  if (borrow.status === 'borrowed') return 2
  if (borrow.status === 'approved') return 1
  return 0
}

function isTerminal(borrow: Borrow) {
  return borrow.status === 'rejected' || borrow.status === 'canceled'
}

function timeProgress(borrow: Borrow) {
  const start = new Date(borrow.borrowed_at ?? borrow.requested_start_at).getTime()
  const end = new Date(borrow.expected_return_at).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  return Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100))
}

export function MyBorrowsPage({ embedded = false, refreshToken = 0 }: ActivityViewProps) {
  const [params, setParams] = useSearchParams()
  const record = params.get('record')
  const role: BorrowRole = params.get('role') === 'owner' ? 'owner' : 'borrower'
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<BorrowList | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null)
  const submitting = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setData(null)
    const request = record ? borrowsApi.mine(role, page, controller.signal, record) : borrowsApi.mine(role, page, controller.signal)
    request
      .then(result => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch(failure => {
        if (!controller.signal.aborted) setError(errorMessage(failure))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [role, page, revision, refreshToken, record])

  useEffect(() => {
    if (!data) return
    setExpandedId(current => {
      if (current && data.borrows.some(borrow => borrow.id === current)) return current
      return data.borrows.find(borrow => borrow.status === 'pending')?.id ?? null
    })
  }, [data])

  const setRole = (nextRole: BorrowRole) => {
    const next = new URLSearchParams(params)
    next.set('role', nextRole)
    next.delete('page')
    next.delete('record')
    setParams(next)
    setPage(1)
    setMessage(null)
  }

  const act = async (borrow: Borrow, action: BorrowAction) => {
    if (submitting.current) return
    submitting.current = true
    setBusy(borrow.id)
    setError(null)
    setMessage(null)
    try {
      const updated = await borrowsApi.action(borrow.id, action)
      setData(current => current && ({
        ...current,
        borrows: current.borrows.map(row => row.id === borrow.id ? updated : row),
      }))
      setMessage(
        action === 'approve'
          ? '已同意借用，双方可以协商线下交接。'
          : action === 'reject'
            ? '借用申请已拒绝。'
            : action === 'cancel'
              ? '借用申请已取消。'
              : action === 'confirm-handover'
                ? updated.status === 'borrowed'
                  ? '双方已确认交接，物品进入借用中。'
                  : '你的交接确认已记录，等待对方确认。'
                : updated.status === 'completed'
                  ? '双方已确认归还，物品恢复可借。'
                  : '你的归还确认已记录，等待对方确认。',
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(null)
      setConfirmAction(null)
    }
  }

  const requestAction = (borrow: Borrow, action: BorrowAction) => {
    const isOwner = role === 'owner'
    const title = action === 'cancel'
      ? borrow.status === 'pending' ? '取消这次借用申请？' : '取消这次借用交接？'
      : action === 'reject'
        ? '拒绝这次借用申请？'
        : action === 'confirm-handover'
          ? isOwner ? '确认已交出物品？' : '确认收到物品？'
          : isOwner ? '确认已收到归还物品？' : '确认已归还物品？'
    const description = action === 'cancel'
      ? borrow.status === 'pending'
        ? '取消后本次申请会终止。'
        : '双方都尚未确认交接，取消后本次申请会终止。'
      : action === 'reject'
        ? '拒绝后借用人会看到申请已终止，历史记录仍会保留。'
        : action === 'confirm-handover'
          ? '请仅在完成线下交接后确认。'
          : '请仅在完成线下归还后确认。'
    const label = action === 'cancel'
      ? '确认取消'
      : action === 'reject'
        ? '确认拒绝'
        : action === 'confirm-handover'
          ? '确认交接'
          : '确认归还'
    setConfirmAction({ borrow, action, title, description, label })
  }

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const content = (
    <main className={embedded ? 'activity-panel' : 'page-width activity-page'}>
      {!embedded && (
        <div className="activity-heading">
          <div><h1>我的借还</h1><p>处理借用申请、线下交接和归还确认。</p></div>
          <Button variant="outline" onClick={() => setRevision(value => value + 1)} disabled={loading}>
            <RefreshCw size={16} />刷新
          </Button>
        </div>
      )}

      <div className="activity-toolbar">
        <Tabs value={role} onValueChange={value => setRole(value as BorrowRole)}>
          <TabsList aria-label="借还角色">
            <TabsTrigger value="borrower"><ArrowDownLeft size={16} />我借入的</TabsTrigger>
            <TabsTrigger value="owner"><ArrowUpRight size={16} />我借出的</TabsTrigger>
          </TabsList>
        </Tabs>
        {data && <span>{role === 'borrower' ? '我借入的' : '我借出的'} · {data.total} 笔</span>}
      </div>

      {record && <Button variant="ghost" onClick={() => setRole(role)}>查看全部借还记录</Button>}
      {message && <p className="activity-feedback" role="status">{message}</p>}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>借还记录加载失败</AlertTitle>
          <AlertDescription>{error}<Button variant="ghost" size="sm" onClick={() => setRevision(value => value + 1)}>重试</Button></AlertDescription>
        </Alert>
      )}

      {loading && (
        <div className="activity-list" aria-label="正在加载借还">
          {[0, 1].map(index => (
            <div className="activity-record-skeleton" key={index}>
              <Skeleton className="h-[78px] w-[104px]" />
              <div><Skeleton className="h-5 w-48" /><Skeleton className="mt-3 h-4 w-72" /><Skeleton className="mt-3 h-3 w-40" /></div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && data && (
        data.borrows.length ? (
          <div className="activity-list">
            {data.borrows.map(borrow => {
              const mineHandover = role === 'owner'
                ? Boolean(borrow.owner_handover_confirmed_at)
                : Boolean(borrow.borrower_handover_confirmed_at)
              const mineReturn = role === 'owner'
                ? Boolean(borrow.owner_return_confirmed_at)
                : Boolean(borrow.borrower_return_confirmed_at)
              const handoverStarted = Boolean(borrow.owner_handover_confirmed_at || borrow.borrower_handover_confirmed_at)
              const overdue = (borrow.status === 'borrowed' || borrow.status === 'return_pending')
                && new Date(borrow.expected_return_at).getTime() < Date.now()
              const progress = timeProgress(borrow)
              const isOpen = expandedId === borrow.id
              return (
                <article className="activity-record" key={borrow.id} aria-label={`借还 ${borrow.id}`}>
                  <Link className="activity-record-media" to={`/items/${borrow.item_id}`}>
                    {borrow.item.images[0]
                      ? <img src={imageUrl(borrow.item.images[0].url)} alt={borrow.item.title} />
                      : <Repeat2 size={26} strokeWidth={1.4} />}
                  </Link>
                  <div className="activity-record-main">
                    <div className="activity-record-top">
                      <div>
                        <div className="activity-record-kicker">
                          <Badge variant="outline">{role === 'owner' ? '我借出的' : '我借入的'}</Badge>
                          <span>免费借还 #{borrow.id}</span>
                        </div>
                        <h2><Link to={`/items/${borrow.item_id}`}>{borrow.item.title}</Link></h2>
                      </div>
                      <div className="activity-status-stack">
                        {overdue && <Badge className="activity-status" data-status="canceled">已逾期</Badge>}
                        <Badge className="activity-status" data-status={borrow.status}>{BORROW_STATUS_LABELS[borrow.status]}</Badge>
                      </div>
                    </div>

                    <div className="activity-record-meta">
                      <span>对方：{role === 'borrower' ? borrow.owner.nickname : borrow.borrower.nickname}</span>
                      <span><CalendarDays size={14} />申请于 {formatTime(borrow.created_at)}</span>
                      <span><CalendarDays size={14} />计划开始 {formatTime(borrow.requested_start_at)}</span>
                      <span><CalendarDays size={14} />预计归还 {formatTime(borrow.expected_return_at)}</span>
                    </div>

                    {(borrow.status === 'borrowed' || borrow.status === 'return_pending') && progress !== null && (
                      <div className="activity-time-progress">
                        <div><span>借用时间进度</span><span>{overdue ? '已超过预计归还时间' : `预计 ${formatTime(borrow.expected_return_at)} 归还`}</span></div>
                        <Progress value={progress} aria-label="借用时间进度" />
                      </div>
                    )}
                    {overdue && (
                      <Alert variant="destructive" className="activity-overdue-alert">
                        <ClockAlert size={17} />
                        <AlertTitle>已超过预计归还时间</AlertTitle>
                        <AlertDescription>请尽快联系对方确认归还时间。</AlertDescription>
                      </Alert>
                    )}

                    <div className="activity-record-actions">
                      {(['approved', 'borrowed', 'return_pending', 'completed'] as const).includes(borrow.status as never) && <ContactButton context="borrow" id={borrow.id} />}
                      {borrow.status === 'pending' && role === 'borrower' && (
                        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(borrow, 'cancel')}>取消申请</Button>
                      )}
                      {borrow.status === 'pending' && role === 'owner' && (
                        <>
                          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(borrow, 'reject')}>拒绝申请</Button>
                          <Button size="sm" disabled={busy !== null} onClick={() => void act(borrow, 'approve')}>同意申请</Button>
                        </>
                      )}
                      {borrow.status === 'approved' && (
                        <>
                          {!handoverStarted && <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(borrow, 'cancel')}>取消待交接</Button>}
                          {mineHandover
                            ? <span className="activity-waiting"><Clock3 size={15} />等待{role === 'owner' ? '借用人' : '物主'}确认交接</span>
                            : <Button size="sm" disabled={busy !== null} onClick={() => requestAction(borrow, 'confirm-handover')}>{role === 'owner' ? '确认已交出物品' : '确认已收到物品'}</Button>}
                        </>
                      )}
                      {(borrow.status === 'borrowed' || borrow.status === 'return_pending') && (
                        mineReturn
                          ? <span className="activity-waiting"><Clock3 size={15} />等待{role === 'owner' ? '借用人' : '物主'}确认归还</span>
                          : <Button size="sm" disabled={busy !== null} onClick={() => requestAction(borrow, 'confirm-return')}>{role === 'owner' ? '确认已收到归还物品' : '确认已归还物品'}</Button>
                      )}
                      <ReportButton target="borrow" id={borrow.id} subject={borrow.item.title} menu />
                    </div>

                    <Collapsible open={isOpen} onOpenChange={open => setExpandedId(open ? borrow.id : null)}>
                      <Separator />
                      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="activity-expand" aria-expanded={isOpen} />}>
                        查看进度<ChevronDown className={isOpen ? 'is-open' : ''} size={16} />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="activity-record-details">
                        {isTerminal(borrow) ? (
                          <div className="activity-terminal">
                            <span>{BORROW_STATUS_LABELS[borrow.status]}</span>
                            <p>{borrow.status === 'rejected' ? '物主拒绝了这次借用申请。' : '本次借用申请已取消。'}</p>
                          </div>
                        ) : (
                          <>
                            <ActivityStepper steps={borrowSteps} current={stepFor(borrow)} />
                            <div className="activity-date-grid">
                              <span><CalendarDays size={14} />计划开始 {formatTime(borrow.requested_start_at)}</span>
                              <span><CalendarDays size={14} />计划归还 {formatTime(borrow.expected_return_at)}</span>
                            </div>
                            {borrow.note && <p className="activity-note">申请备注：{borrow.note}</p>}
                            {borrow.status === 'approved' && (
                              <div className="activity-confirmations">
                                <ConfirmationItem label="物主交出物品" confirmed={Boolean(borrow.owner_handover_confirmed_at)} time={borrow.owner_handover_confirmed_at} />
                                <ConfirmationItem label="借用人收到物品" confirmed={Boolean(borrow.borrower_handover_confirmed_at)} time={borrow.borrower_handover_confirmed_at} />
                              </div>
                            )}
                            {(borrow.status === 'borrowed' || borrow.status === 'return_pending') && (
                              <div className="activity-confirmations">
                                <ConfirmationItem label="借用人已归还" confirmed={Boolean(borrow.borrower_return_confirmed_at)} time={borrow.borrower_return_confirmed_at} />
                                <ConfirmationItem label="物主收到归还" confirmed={Boolean(borrow.owner_return_confirmed_at)} time={borrow.owner_return_confirmed_at} />
                              </div>
                            )}
                            {borrow.borrowed_at && <p className="activity-complete-time">实际借出：{formatTime(borrow.borrowed_at)}</p>}
                            {borrow.completed_at && <p className="activity-complete-time">归还完成：{formatTime(borrow.completed_at)}</p>}
                          </>
                        )}
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <Empty className="activity-empty">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Repeat2 /></EmptyMedia>
              <EmptyTitle>还没有借还记录</EmptyTitle>
              <EmptyDescription>从物品详情提交借用申请，或等待其他同学申请。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Button nativeButton={false} render={<Link to="/items?mode=borrow" />} variant="outline">浏览免费借还</Button></EmptyContent>
          </Empty>
        )
      )}

      {!loading && data && pageCount > 1 && (
        <Pagination className="activity-pagination">
          <PaginationContent>
            <PaginationItem><PaginationPrevious href="#" text="上一页" aria-disabled={page === 1} onClick={event => { event.preventDefault(); if (page > 1) setPage(page - 1) }} /></PaginationItem>
            <PaginationItem><span className="activity-page-number">{page} / {pageCount}</span></PaginationItem>
            <PaginationItem><PaginationNext href="#" text="下一页" aria-disabled={page >= pageCount} onClick={event => { event.preventDefault(); if (page < pageCount) setPage(page + 1) }} /></PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </main>
  )

  return (
    <>
      {embedded ? content : <div className="min-h-screen"><SiteHeader />{content}</div>}
      <AlertDialog open={Boolean(confirmAction)} onOpenChange={open => { if (!open) setConfirmAction(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy !== null}>返回</AlertDialogCancel>
            <AlertDialogAction disabled={busy !== null} onClick={event => { event.preventDefault(); if (confirmAction) void act(confirmAction.borrow, confirmAction.action) }}>
              {busy !== null && <Spinner />}{confirmAction?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ConfirmationItem({ label, confirmed, time }: { label: string; confirmed: boolean; time: string | null }) {
  return (
    <div className="activity-confirmation" data-confirmed={confirmed}>
      <motion.span
        className="activity-confirmation-icon"
        key={confirmed ? 'confirmed' : 'pending'}
        initial={{ opacity: .45, scale: .82 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: .16 }}
      >
        {confirmed ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
      </motion.span>
      <div><strong>{label}</strong><span>{confirmed ? time ? `已于 ${formatTime(time)} 确认` : '已确认' : '等待确认'}</span></div>
    </div>
  )
}
