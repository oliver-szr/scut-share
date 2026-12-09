import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'
import { errorMessage } from '../api/client'
import { imageUrl } from '../api/items'
import { TRADE_STATUS_LABELS, tradesApi } from '../api/trades'
import type { Trade, TradeAction, TradeList, TradeRole } from '../api/trades'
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../components/ui/collapsible'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../components/ui/empty'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '../components/ui/pagination'
import { Separator } from '../components/ui/separator'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import type { ActivityViewProps } from './WorkbenchPage'

const tradeSteps = ['购买意向', '物品预留', '双方确认', '已成交']

type ConfirmAction = {
  trade: Trade
  action: 'reject' | 'cancel' | 'confirm'
  title: string
  description: string
  label: string
}

function tradeStep(trade: Trade) {
  if (trade.status === 'completed') return 3
  if (trade.status === 'reserved') return 2
  return 0
}

function roleLabel(role: TradeRole) {
  return role === 'buyer' ? '我买入的' : '我卖出的'
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN')
}

export function MyTradesPage({ embedded = false, refreshToken = 0 }: ActivityViewProps) {
  const [params, setParams] = useSearchParams()
  const role: TradeRole = params.get('role') === 'seller' ? 'seller' : 'buyer'
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<TradeList | null>(null)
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
    tradesApi.mine(role, page, controller.signal)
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
  }, [role, page, revision, refreshToken])

  useEffect(() => {
    if (!data) return
    setExpandedId(current => {
      if (current && data.trades.some(trade => trade.id === current)) return current
      return data.trades.find(trade => trade.status === 'pending')?.id ?? null
    })
  }, [data])

  const setRole = (nextRole: TradeRole) => {
    const next = new URLSearchParams(params)
    next.set('role', nextRole)
    next.delete('page')
    setParams(next)
    setPage(1)
    setMessage(null)
  }

  const act = async (trade: Trade, action: TradeAction) => {
    if (submitting.current) return
    submitting.current = true
    setBusy(trade.id)
    setError(null)
    setMessage(null)
    try {
      const updated = await tradesApi.action(trade.id, action)
      setData(current => current && ({
        ...current,
        trades: current.trades.map(row => row.id === trade.id ? updated : row),
      }))
      setExpandedId(updated.status === 'pending' ? updated.id : expandedId)
      setMessage(
        action === 'accept'
          ? '已预留，可联系对方协商线下付款和交付。'
          : action === 'confirm'
            ? updated.status === 'completed'
              ? '双方已确认，交易完成。'
              : '你的成交确认已记录，等待对方确认。'
            : action === 'reject'
              ? '购买申请已拒绝。'
              : '本次交易已取消。',
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(null)
      setConfirmAction(null)
    }
  }

  const requestAction = (trade: Trade, action: 'reject' | 'cancel' | 'confirm') => {
    if (action === 'reject') {
      setConfirmAction({
        trade,
        action,
        title: '拒绝这次购买申请？',
        description: '拒绝后买家将看到申请已终止，历史记录仍会保留。',
        label: '确认拒绝',
      })
    } else if (action === 'cancel') {
      setConfirmAction({
        trade,
        action,
        title: '取消这次交易？',
        description: trade.status === 'pending'
          ? '取消后购买申请会终止。'
          : '双方都尚未确认时，取消后物品会恢复可申请。',
        label: '确认取消',
      })
    } else {
      setConfirmAction({
        trade,
        action,
        title: '确认交易完成？',
        description: '请仅在双方已在线下完成付款和物品交接后确认。',
        label: '确认成交',
      })
    }
  }

  const loadAgain = () => {
    setRevision(value => value + 1)
  }

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const content = (
    <main className={embedded ? 'activity-panel' : 'page-width activity-page'}>
      {!embedded && (
        <div className="activity-heading">
          <div><h1>我的交易</h1><p>处理购买意向、线下交接和双方确认。</p></div>
          <Button variant="outline" onClick={loadAgain} disabled={loading}>
            <RefreshCw size={16} />
            刷新
          </Button>
        </div>
      )}

      <div className="activity-toolbar">
        <Tabs value={role} onValueChange={value => setRole(value as TradeRole)}>
          <TabsList aria-label="交易角色">
            <TabsTrigger value="buyer">
              <ArrowDownLeft size={16} />
              我买入的
            </TabsTrigger>
            <TabsTrigger value="seller">
              <ArrowUpRight size={16} />
              我卖出的
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {data && <span>{roleLabel(role)} · {data.total} 笔</span>}
      </div>

      {message && <p className="activity-feedback" role="status">{message}</p>}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>交易记录加载失败</AlertTitle>
          <AlertDescription>
            {error}
            <Button variant="ghost" size="sm" onClick={loadAgain}>重试</Button>
          </AlertDescription>
        </Alert>
      )}

      {loading && (
        <div className="activity-list" aria-label="正在加载交易">
          {[0, 1].map(index => (
            <div className="activity-record-skeleton" key={index}>
              <Skeleton className="h-[78px] w-[104px]" />
              <div><Skeleton className="h-5 w-48" /><Skeleton className="mt-3 h-4 w-72" /><Skeleton className="mt-3 h-3 w-40" /></div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && data && (
        data.trades.length ? (
          <div className="activity-list">
            {data.trades.map(trade => {
              const mineConfirmed = role === 'buyer'
                ? Boolean(trade.buyer_confirmed_at)
                : Boolean(trade.seller_confirmed_at)
              const someoneConfirmed = Boolean(trade.buyer_confirmed_at || trade.seller_confirmed_at)
              const terminal = trade.status === 'rejected' || trade.status === 'canceled'
              const isOpen = expandedId === trade.id
              const statusText = role === 'seller' && trade.status === 'pending'
                ? '待处理'
                : TRADE_STATUS_LABELS[trade.status]

              return (
                <article className="activity-record" aria-label={`交易 ${trade.id}`} key={trade.id}>
                  <Link className="activity-record-media" to={`/items/${trade.item_id}`}>
                    {trade.item.images[0]
                      ? <img src={imageUrl(trade.item.images[0].url)} alt={trade.item.title} />
                      : <ShoppingBag size={26} strokeWidth={1.4} />}
                  </Link>

                  <div className="activity-record-main">
                    <div className="activity-record-top">
                      <div>
                        <div className="activity-record-kicker">
                          <Badge variant="outline">{roleLabel(role)}</Badge>
                          <span>交易 #{trade.id}</span>
                        </div>
                        <h2><Link to={`/items/${trade.item_id}`}>{trade.item.title}</Link></h2>
                      </div>
                      <Badge className="activity-status" data-status={trade.status}>{statusText}</Badge>
                    </div>

                    <div className="activity-record-meta">
                      <span>对方：{role === 'buyer' ? trade.seller.nickname : trade.buyer.nickname}</span>
                      <span><CalendarDays size={14} />{formatTime(trade.created_at)}</span>
                      <span>意向价格 ¥{(trade.price_cents_snapshot / 100).toFixed(2)}</span>
                    </div>

                    <div className="activity-record-actions">
                      {trade.status !== 'rejected' && trade.status !== 'canceled' && <ContactButton context="trade" id={trade.id} />}
                      {trade.status === 'pending' && role === 'buyer' && (
                        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(trade, 'cancel')}>
                          取消申请
                        </Button>
                      )}
                      {trade.status === 'pending' && role === 'seller' && (
                        <>
                          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(trade, 'reject')}>
                            拒绝申请
                          </Button>
                          <Button size="sm" disabled={busy !== null} onClick={() => void act(trade, 'accept')}>
                            {busy === trade.id && <Spinner />}
                            接受申请
                          </Button>
                        </>
                      )}
                      {trade.status === 'reserved' && (
                        <>
                          {!someoneConfirmed && (
                            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(trade, 'cancel')}>
                              取消预留
                            </Button>
                          )}
                          {mineConfirmed
                            ? <span className="activity-waiting"><Clock3 size={15} />你已确认，等待{role === 'buyer' ? '卖家' : '买家'}确认</span>
                            : (
                              <Button size="sm" disabled={busy !== null} onClick={() => requestAction(trade, 'confirm')}>
                                确认交易完成
                              </Button>
                            )}
                        </>
                      )}
                      <ReportButton target="trade" id={trade.id} subject={trade.item.title} menu />
                    </div>

                    <Collapsible open={isOpen} onOpenChange={open => setExpandedId(open ? trade.id : null)}>
                      <Separator />
                      <CollapsibleTrigger
                        render={<Button variant="ghost" size="sm" className="activity-expand" aria-expanded={isOpen} />}
                      >
                        查看进度
                        <ChevronDown className={isOpen ? 'is-open' : ''} size={16} />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="activity-record-details">
                        {terminal ? (
                          <div className="activity-terminal">
                            <span>{TRADE_STATUS_LABELS[trade.status]}</span>
                            <p>{trade.status === 'rejected' ? '卖家拒绝了这次购买申请。' : '本次交易已取消。'}</p>
                          </div>
                        ) : (
                          <>
                            <ActivityStepper steps={tradeSteps} current={tradeStep(trade)} />
                            {trade.note && <p className="activity-note">购买备注：{trade.note}</p>}
                            {trade.status === 'reserved' && (
                              <div className="activity-confirmations">
                                <ConfirmationItem
                                  label="买家确认"
                                  confirmed={Boolean(trade.buyer_confirmed_at)}
                                  time={trade.buyer_confirmed_at}
                                />
                                <ConfirmationItem
                                  label="卖家确认"
                                  confirmed={Boolean(trade.seller_confirmed_at)}
                                  time={trade.seller_confirmed_at}
                                />
                              </div>
                            )}
                            {trade.completed_at && <p className="activity-complete-time">成交时间：{formatTime(trade.completed_at)}</p>}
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
              <EmptyMedia variant="icon"><ShoppingBag /></EmptyMedia>
              <EmptyTitle>还没有{role === 'buyer' ? '购买' : '卖出'}记录</EmptyTitle>
              <EmptyDescription>从校园集市发起购买意向，或等待其他同学申请。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Button nativeButton={false} render={<Link to="/" />} variant="outline">去逛集市</Button></EmptyContent>
          </Empty>
        )
      )}

      {!loading && data && pageCount > 1 && (
        <Pagination className="activity-pagination">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                text="上一页"
                aria-disabled={page === 1}
                onClick={event => {
                  event.preventDefault()
                  if (page > 1) setPage(page - 1)
                }}
              />
            </PaginationItem>
            <PaginationItem><span className="activity-page-number">{page} / {pageCount}</span></PaginationItem>
            <PaginationItem>
              <PaginationNext
                href="#"
                text="下一页"
                aria-disabled={page >= pageCount}
                onClick={event => {
                  event.preventDefault()
                  if (page < pageCount) setPage(page + 1)
                }}
              />
            </PaginationItem>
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
            <AlertDialogAction
              disabled={busy !== null}
              onClick={event => {
                event.preventDefault()
                if (confirmAction) void act(confirmAction.trade, confirmAction.action)
              }}
            >
              {busy !== null && <Spinner />}
              {confirmAction?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ConfirmationItem({
  label,
  confirmed,
  time,
}: {
  label: string
  confirmed: boolean
  time: string | null
}) {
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
      <div>
        <strong>{label}</strong>
        <span>{confirmed ? time ? `已于 ${formatTime(time)} 确认` : '已确认' : '等待确认'}</span>
      </div>
    </div>
  )
}
