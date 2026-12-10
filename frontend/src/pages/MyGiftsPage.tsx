import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Gift as GiftIcon,
  RefreshCw,
} from 'lucide-react'
import { errorMessage } from '../api/client'
import { imageUrl } from '../api/items'
import { GIFT_STATUS, giftsApi } from '../api/gifts'
import type { Gift, GiftAction, GiftList } from '../api/gifts'
import { ActivityStepper } from '../components/ActivityStepper'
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
import { Separator } from '../components/ui/separator'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import type { ActivityViewProps } from './WorkbenchPage'

const giftSteps = ['领取申请', '物主同意', '双方交接', '转赠完成']

type GiftRole = 'owner' | 'recipient'
type ConfirmAction = {
  gift: Gift
  action: GiftAction
  title: string
  description: string
  label: string
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN')
}

function giftStep(gift: Gift) {
  if (gift.status === 'completed') return 3
  if (gift.status === 'approved') {
    return gift.owner_confirmed_at || gift.recipient_confirmed_at ? 2 : 1
  }
  return 0
}

export function MyGiftsPage({ embedded = false, refreshToken = 0 }: ActivityViewProps) {
  const [params, setParams] = useSearchParams()
  const record = params.get('record')
  const role: GiftRole = params.get('role') === 'recipient' ? 'recipient' : 'owner'
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<GiftList | null>(null)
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
    const request = record ? giftsApi.mine(role, page, controller.signal, record) : giftsApi.mine(role, page, controller.signal)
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
      if (current && data.gifts.some(gift => gift.id === current)) return current
      return data.gifts.find(gift => gift.status === 'pending')?.id ?? null
    })
  }, [data])

  const setRole = (nextRole: GiftRole) => {
    const next = new URLSearchParams(params)
    next.set('role', nextRole)
    next.delete('page')
    next.delete('record')
    setParams(next)
    setPage(1)
    setMessage(null)
  }

  const act = async (gift: Gift, action: GiftAction) => {
    if (submitting.current) return
    submitting.current = true
    setBusy(gift.id)
    setError(null)
    setMessage(null)
    try {
      const updated = await giftsApi.action(gift.id, action)
      if (action === 'approve') {
        setData(await giftsApi.mine(role, page, undefined, record))
      } else {
        setData(current => current && ({
          ...current,
          gifts: current.gifts.map(row => row.id === gift.id ? updated : row),
        }))
      }
      setMessage(
        action === 'approve'
          ? '已同意领取，其余待处理申请会自动拒绝。'
          : action === 'reject'
            ? '领取申请已拒绝。'
            : action === 'cancel'
              ? '领取申请已取消。'
              : updated.status === 'completed'
                ? '双方已确认交接，转赠完成。'
                : '你的交接确认已记录，等待对方确认。',
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(null)
      setConfirmAction(null)
    }
  }

  const requestAction = (gift: Gift, action: GiftAction) => {
    const isOwner = role === 'owner'
    const title = action === 'approve'
      ? '同意这次领取申请？'
      : action === 'reject'
        ? '拒绝这次领取申请？'
        : action === 'cancel'
          ? '取消这次领取申请？'
          : isOwner ? '确认已交付物品？' : '确认已领取物品？'
    const description = action === 'approve'
      ? '同意后，同一物品的其他待处理申请将自动拒绝。'
      : action === 'reject'
        ? '拒绝后领取人会看到申请已终止。'
        : action === 'cancel'
          ? '取消后本次领取申请会终止。'
          : '请仅在完成线下交接后确认。'
    const label = action === 'approve'
      ? '确认同意'
      : action === 'reject'
        ? '确认拒绝'
        : action === 'cancel'
          ? '确认取消'
          : isOwner ? '确认交付' : '确认领取'
    setConfirmAction({ gift, action, title, description, label })
  }

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const content = (
    <main className={embedded ? 'activity-panel' : 'page-width activity-page'}>
      {!embedded && (
        <div className="activity-heading">
          <div><h1>我的转赠</h1><p>处理领取申请和线下交付确认。</p></div>
          <Button variant="outline" onClick={() => setRevision(value => value + 1)} disabled={loading}>
            <RefreshCw size={16} />刷新
          </Button>
        </div>
      )}

      <div className="activity-toolbar">
        <Tabs value={role} onValueChange={value => setRole(value as GiftRole)}>
          <TabsList aria-label="转赠角色">
            <TabsTrigger value="recipient"><ArrowDownLeft size={16} />我申请领取的</TabsTrigger>
            <TabsTrigger value="owner"><ArrowUpRight size={16} />我赠出的</TabsTrigger>
          </TabsList>
        </Tabs>
        {data && <span>{role === 'recipient' ? '我申请领取的' : '我赠出的'} · {data.total} 笔</span>}
      </div>

      {record && <Button variant="ghost" onClick={() => setRole(role)}>查看全部转赠记录</Button>}
      {message && <p className="activity-feedback" role="status">{message}</p>}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>转赠记录加载失败</AlertTitle>
          <AlertDescription>{error}<Button variant="ghost" size="sm" onClick={() => setRevision(value => value + 1)}>重试</Button></AlertDescription>
        </Alert>
      )}

      {loading && (
        <div className="activity-list" aria-label="正在加载转赠">
          {[0, 1].map(index => (
            <div className="activity-record-skeleton" key={index}>
              <Skeleton className="h-[78px] w-[104px]" />
              <div><Skeleton className="h-5 w-48" /><Skeleton className="mt-3 h-4 w-72" /><Skeleton className="mt-3 h-3 w-40" /></div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && data && (
        data.gifts.length ? (
          <div className="activity-list">
            {data.gifts.map(gift => {
              const mineConfirmed = role === 'owner' ? Boolean(gift.owner_confirmed_at) : Boolean(gift.recipient_confirmed_at)
              const someoneConfirmed = Boolean(gift.owner_confirmed_at || gift.recipient_confirmed_at)
              const terminal = gift.status === 'rejected' || gift.status === 'canceled'
              const isOpen = expandedId === gift.id
              return (
                <article className="activity-record" key={gift.id} aria-label={`转赠 ${gift.id}`}>
                  <Link className="activity-record-media" to={`/items/${gift.item_id}`}>
                    {gift.item.images[0] ? <img src={imageUrl(gift.item.images[0].url)} alt={gift.item.title} /> : <GiftIcon size={26} strokeWidth={1.4} />}
                  </Link>
                  <div className="activity-record-main">
                    <div className="activity-record-top">
                      <div>
                        <div className="activity-record-kicker">
                          <Badge variant="outline">{role === 'owner' ? '我赠出的' : '我申请领取的'}</Badge>
                          <span>转赠 #{gift.id}</span>
                        </div>
                        <h2><Link to={`/items/${gift.item_id}`}>{gift.item.title}</Link></h2>
                      </div>
                      <Badge className="activity-status" data-status={gift.status}>{GIFT_STATUS[gift.status]}</Badge>
                    </div>
                    <div className="activity-record-meta">
                      <span>对方：{role === 'owner' ? gift.recipient.nickname : gift.owner.nickname}</span>
                      <span>申请时间 {formatTime(gift.created_at)}</span>
                    </div>
                    <div className="activity-record-actions">
                      {gift.status === 'pending' && role === 'recipient' && (
                        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(gift, 'cancel')}>取消领取申请</Button>
                      )}
                      {gift.status === 'pending' && role === 'owner' && (
                        <>
                          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(gift, 'reject')}>拒绝领取</Button>
                          <Button size="sm" disabled={busy !== null} onClick={() => requestAction(gift, 'approve')}>同意领取</Button>
                        </>
                      )}
                      {gift.status === 'approved' && (
                        <>
                          {!someoneConfirmed && <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => requestAction(gift, 'cancel')}>取消待交接</Button>}
                          {mineConfirmed
                            ? <span className="activity-waiting"><Clock3 size={15} />等待{role === 'owner' ? '领取方' : '赠予方'}确认</span>
                            : <Button size="sm" disabled={busy !== null} onClick={() => requestAction(gift, 'confirm')}>{role === 'owner' ? '确认已交付物品' : '确认已领取物品'}</Button>}
                        </>
                      )}
                    </div>

                    <Collapsible open={isOpen} onOpenChange={open => setExpandedId(open ? gift.id : null)}>
                      <Separator />
                      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="activity-expand" aria-expanded={isOpen} />}>
                        查看进度<ChevronDown className={isOpen ? 'is-open' : ''} size={16} />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="activity-record-details">
                        {terminal ? (
                          <div className="activity-terminal">
                            <span>{GIFT_STATUS[gift.status]}</span>
                            <p>{gift.status === 'rejected' ? '物主拒绝了这次领取申请。' : '本次领取申请已取消。'}</p>
                          </div>
                        ) : (
                          <>
                            <ActivityStepper steps={giftSteps} current={giftStep(gift)} />
                            {gift.note && <p className="activity-note">领取备注：{gift.note}</p>}
                            {gift.status === 'approved' && (
                              <div className="activity-confirmations">
                                <ConfirmationItem label="赠予方交付" confirmed={Boolean(gift.owner_confirmed_at)} time={gift.owner_confirmed_at} />
                                <ConfirmationItem label="领取方签收" confirmed={Boolean(gift.recipient_confirmed_at)} time={gift.recipient_confirmed_at} />
                              </div>
                            )}
                            {gift.completed_at && <p className="activity-complete-time">完成时间：{formatTime(gift.completed_at)}</p>}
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
              <EmptyMedia variant="icon"><GiftIcon /></EmptyMedia>
              <EmptyTitle>还没有转赠记录</EmptyTitle>
              <EmptyDescription>从物品详情申请领取，或发布免费转赠物品。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Button nativeButton={false} render={<Link to="/items?mode=gift" />} variant="outline">浏览免费转赠</Button></EmptyContent>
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
            <AlertDialogAction disabled={busy !== null} onClick={event => { event.preventDefault(); if (confirmAction) void act(confirmAction.gift, confirmAction.action) }}>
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
