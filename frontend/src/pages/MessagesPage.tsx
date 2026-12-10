import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { motion } from 'motion/react'
import {
  ArrowLeft,
  ChevronRight,
  MessageCircle,
  PackageOpen,
  RefreshCw,
  Send,
} from 'lucide-react'
import { errorMessage } from '../api/client'
import { conversationsApi } from '../api/conversations'
import type { Conversation, ConversationList, Message } from '../api/conversations'
import { imageUrl } from '../api/items'
import { useAuth } from '../auth/AuthContext'
import { ReportButton } from '../components/ReportButton'
import { SiteHeader } from '../components/SiteHeader'
import { InfoHint } from '../components/InfoHint'
import { modeLabels, statusLabels } from '../components/product-card-1'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Avatar, AvatarFallback } from '../components/ui/avatar'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../components/ui/empty'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '../components/ui/item'
import { InputGroup } from '../components/ui/input-group'
import { ScrollArea } from '../components/ui/scroll-area'
import { Separator } from '../components/ui/separator'
import { Skeleton } from '../components/ui/skeleton'
import { Textarea } from '../components/ui/textarea'

function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const rows = new Map(current.map(message => [message.id, message]))
  incoming.forEach(message => rows.set(message.id, message))
  return [...rows.values()].sort((a, b) => a.id - b.id)
}

function formatTime(value: string | null) {
  if (!value) return ''
  return new Date(value).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function dayKey(value: string) {
  const date = new Date(value)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function dayLabel(value: string) {
  return new Date(value).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

function messageGroups(messages: Message[]) {
  const groups: { key: string; label: string; messages: Message[] }[] = []
  messages.forEach(message => {
    const key = dayKey(message.created_at)
    const current = groups.at(-1)
    if (current?.key === key) current.messages.push(message)
    else groups.push({ key, label: dayLabel(message.created_at), messages: [message] })
  })
  return groups
}

function itemPrice(item: Conversation['item']) {
  if (item.mode === 'borrow') return '免费借用'
  if (item.mode === 'gift') return '免费领取'
  if (item.price_cents == null) return '价格待定'
  const amount = item.price_cents / 100
  return `¥${amount % 1 ? amount.toFixed(2) : amount.toFixed(0)}`
}

function itemStatus(item: Conversation['item']) {
  if (item.status === 'withdrawn') return '已下架'
  return item.availability ? statusLabels[item.availability] : ''
}

function contextLabel(context: Conversation['context_type']) {
  return context === 'sale_item' ? '二手咨询' : context === 'gift_item' ? '免费转赠' : '免费借还'
}

function businessMessageLink(message: Message, itemId: number, own: boolean) {
  if (message.event === 'item_shared') return { to: '/items/' + itemId, action: '查看物品' }
  if (!message.record_id) return null
  const record = '&record=' + message.record_id
  if (message.event === 'gift_requested') return {
    to: '/activity?tab=gifts&role=' + (own ? 'recipient' : 'owner') + record,
    action: own ? '查看领取申请' : '审核领取申请',
  }
  if (message.event === 'borrow_requested') return {
    to: '/activity?tab=borrows&role=' + (own ? 'borrower' : 'owner') + record,
    action: own ? '查看借用申请' : '审核借用申请',
  }
  if (message.event === 'trade_paid' || message.event === 'trade_requested') return {
    to: '/activity?tab=trades&role=' + (own ? 'buyer' : 'seller') + record,
    action: message.event === 'trade_paid' ? '查看交易' : '查看购买意向',
  }
  return null
}

export function MessagesPage() {
  const { state } = useAuth()
  const [params, setParams] = useSearchParams()
  const rawId = params.get('conversation')
  const selectedId = rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId))
    ? Number(rawId)
    : null
  const [list, setList] = useState<ConversationList | null>(null)
  const [page, setPage] = useState(1)
  const [listRevision, setListRevision] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [revision, setRevision] = useState(0)
  const [hasOlder, setHasOlder] = useState(false)
  const [olderBusy, setOlderBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const selectedRef = useRef(selectedId)
  const pausedRef = useRef(false)
  const sendController = useRef<AbortController | null>(null)
  const olderController = useRef<AbortController | null>(null)
  const feed = useRef<HTMLDivElement | null>(null)
  const keepAtBottom = useRef(true)
  const preserveHeight = useRef<number | null>(null)

  selectedRef.current = selectedId

  useEffect(() => {
    const controller = new AbortController()
    setListLoading(true)
    setListError(null)
    const refresh = (initial: boolean) => {
      if (!initial && document.hidden) return
      void conversationsApi.list(page, controller.signal).then(result => {
        if (!controller.signal.aborted) setList(result)
      })
      .catch(failure => {
        if (!controller.signal.aborted && initial) setListError(errorMessage(failure))
      })
      .finally(() => {
        if (!controller.signal.aborted && initial) setListLoading(false)
      })
    }
    refresh(true)
    const timer = window.setInterval(() => refresh(false), 8000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [page, listRevision])

  const updatePreview = (message: Message) => {
    setList(current => current && ({
      ...current,
      conversations: current.conversations.map(row => row.id === message.conversation_id
        && (!row.last_message || row.last_message.id <= message.id)
        ? {
            ...row,
            last_message: { ...message, content: message.content.slice(0, 100) },
            last_message_at: message.created_at,
            updated_at: message.created_at,
          }
        : row)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id),
    }))
  }

  useEffect(() => {
    const controller = new AbortController()
    let pollController: AbortController | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let disposed = false
    let ready = false
    let inFlight = false
    let cursor = 0
    let readThrough = 0
    let trackedReads = false
    let waitingForApproval = false
    sendController.current?.abort()
    sendController.current = null
    olderController.current?.abort()
    olderController.current = null
    preserveHeight.current = null
    keepAtBottom.current = true
    setSending(false)
    setDraft('')
    setConversation(null)
    setMessages([])
    setChatError(null)
    setHasOlder(false)
    setOlderBusy(false)
    pausedRef.current = false
    setPaused(false)
    setLoading(selectedId !== null)

    const markSeen = async (through: number) => {
      if (!selectedId || document.hidden || !through || !trackedReads || through <= readThrough) return
      try {
        await conversationsApi.markRead(selectedId, through, controller.signal)
        if (disposed) return
        readThrough = Math.max(through, readThrough)
        setList(current => current && ({
          ...current,
          conversations: current.conversations.map(row => row.id === selectedId
            && (row.last_message?.id ?? 0) <= through ? { ...row, unread_count: 0 } : row),
        }))
      } catch {
        // Leave the server's counter as-is and retry at the next visible poll.
      }
    }

    const schedule = () => {
      clearTimeout(timer)
      if (!disposed && ready && !pausedRef.current && !document.hidden) {
        timer = setTimeout(() => void poll(), 8000)
      }
    }

    const poll = async () => {
      if (!selectedId || disposed || document.hidden || pausedRef.current || inFlight) return
      inFlight = true
      pollController = new AbortController()
      try {
        const result = await conversationsApi.messages(
          selectedId,
          { after_id: cursor },
          pollController.signal,
        )
        if (!disposed && !pollController.signal.aborted) {
          setMessages(current => mergeMessages(current, result.messages))
          if (result.messages.length) {
            const last = result.messages[result.messages.length - 1]
            cursor = last.id
            updatePreview(last)
          }
          if (waitingForApproval) {
            const details = await conversationsApi.get(selectedId, pollController.signal)
            if (!disposed && !pollController.signal.aborted) {
              waitingForApproval = details.can_send === false
              setConversation(details)
            }
          }
          void markSeen(cursor)
        }
      } catch (failure) {
        if (!disposed && !pollController.signal.aborted) {
          setChatError(errorMessage(failure))
          pausedRef.current = true
          setPaused(true)
        }
      } finally {
        inFlight = false
        schedule()
      }
    }

    const visibility = () => {
      clearTimeout(timer)
      if (document.hidden) pollController?.abort()
      else { void markSeen(cursor); schedule() }
    }

    document.addEventListener('visibilitychange', visibility)
    if (selectedId) {
      Promise.all([
        conversationsApi.get(selectedId, controller.signal),
        conversationsApi.messages(selectedId, {}, controller.signal),
      ])
        .then(([details, history]) => {
          if (disposed) return
          setConversation(details)
          setMessages(history.messages)
          setHasOlder(history.has_more)
          cursor = history.messages.at(-1)?.id ?? 0
          trackedReads = details.unread_count !== undefined
          waitingForApproval = details.can_send === false
          if (details.unread_count === 0) readThrough = cursor
          ready = true
          void markSeen(cursor)
          schedule()
        })
        .catch(failure => {
          if (!disposed) {
            setChatError(errorMessage(failure))
            pausedRef.current = true
            setPaused(true)
          }
        })
        .finally(() => {
          if (!disposed) setLoading(false)
        })
    }

    return () => {
      disposed = true
      clearTimeout(timer)
      controller.abort()
      pollController?.abort()
      sendController.current?.abort()
      olderController.current?.abort()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [selectedId, revision])

  useLayoutEffect(() => {
    const viewport = feed.current
    if (!viewport) return
    if (preserveHeight.current !== null) {
      viewport.scrollTop += viewport.scrollHeight - preserveHeight.current
      preserveHeight.current = null
      return
    }
    if (keepAtBottom.current) viewport.scrollTop = viewport.scrollHeight
  }, [messages])

  const older = async () => {
    if (!selectedId || olderController.current || !messages.length) return
    const id = selectedId
    const controller = new AbortController()
    olderController.current = controller
    setOlderBusy(true)
    preserveHeight.current = feed.current?.scrollHeight ?? null
    try {
      const result = await conversationsApi.messages(
        id,
        { before_id: messages[0].id },
        controller.signal,
      )
      if (!controller.signal.aborted && selectedRef.current === id) {
        setMessages(current => mergeMessages(current, result.messages))
        setHasOlder(result.has_more)
      }
    } catch (failure) {
      if (!controller.signal.aborted && selectedRef.current === id) {
        setChatError(errorMessage(failure))
        pausedRef.current = true
        setPaused(true)
      }
    } finally {
      if (olderController.current === controller) {
        olderController.current = null
        setOlderBusy(false)
      }
    }
  }

  const send = async () => {
    const content = draft.trim()
    if (!selectedId || !conversation || conversation.can_send === false || !content || content.length > 1000 || sendController.current) return
    const id = selectedId
    const controller = new AbortController()
    sendController.current = controller
    setSending(true)
    if (!pausedRef.current) setChatError(null)
    try {
      const message = await conversationsApi.send(id, content, controller.signal)
      if (!controller.signal.aborted && selectedRef.current === id) {
        keepAtBottom.current = true
        setMessages(current => mergeMessages(current, [message]))
        setDraft('')
        updatePreview(message)
      }
    } catch (failure) {
      if (!controller.signal.aborted && selectedRef.current === id) {
        setChatError(`${errorMessage(failure)} 请重新加载核对消息后再重发。`)
        pausedRef.current = true
        setPaused(true)
      }
    } finally {
      if (sendController.current === controller) {
        sendController.current = null
        setSending(false)
      }
    }
  }

  const active = conversation?.id === selectedId ? conversation : null
  const tradeRecord = active?.trade_record_id && active.trade_role
    ? `/activity?tab=trades&role=${active.trade_role}&record=${active.trade_record_id}` : null
  const groups = messageGroups(messages)
  const pageCount = list ? Math.max(1, Math.ceil(list.total / list.page_size)) : 1
  const activeSummary = active ? [
    active.item.mode ? modeLabels[active.item.mode] : contextLabel(active.context_type),
    itemPrice(active.item),
    itemStatus(active.item),
  ].filter(Boolean).join(' · ') : ''

  return (
    <div className="min-h-screen messages-page">
      <SiteHeader />
      <main className="page-width messages-page-width">
        <header className="messages-page-heading">
          <h1>消息</h1>
          <Button
            variant="ghost"
            size="icon"
            aria-label="刷新会话列表"
            title="刷新会话列表"
            disabled={listLoading}
            onClick={() => setListRevision(value => value + 1)}
          >
            <RefreshCw size={17} />
          </Button>
        </header>

        {rawId && !selectedId && <p className="form-error" role="alert">会话编号无效。</p>}

        <Card className="messages-workspace">
          <div className={`messages-shell ${selectedId ? 'conversation-open' : ''}`}>
            <aside className="conversation-sidebar" aria-label="会话列表">
              <div className="conversation-list-heading">
                <h2>会话</h2>
                {list && <span>{list.total} 个</span>}
              </div>

              {listLoading && (
                <div className="conversation-list-skeleton" aria-label="正在加载会话">
                  {[0, 1, 2].map(index => (
                    <div key={index}>
                      <Skeleton className="size-10 rounded-full" />
                      <div><Skeleton className="h-4 w-32" /><Skeleton className="mt-2 h-3 w-44" /></div>
                    </div>
                  ))}
                </div>
              )}

              {!listLoading && listError && (
                <Alert variant="destructive" className="conversation-list-error">
                  <AlertTitle>会话加载失败</AlertTitle>
                  <AlertDescription>
                    {listError}
                    <Button variant="ghost" size="sm" onClick={() => setListRevision(value => value + 1)}>重试</Button>
                  </AlertDescription>
                </Alert>
              )}

              {!listLoading && !listError && list?.conversations.length === 0 && (
                <Empty className="conversation-list-empty">
                  <EmptyHeader>
                    <EmptyMedia variant="icon"><MessageCircle /></EmptyMedia>
                    <EmptyTitle>还没有会话</EmptyTitle>
                    <EmptyDescription>从物品详情或已同意的借还记录开始沟通。</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}

              {!listLoading && !listError && list && list.conversations.length > 0 && (
                <ScrollArea className="conversation-scroll" viewportClassName="conversation-scroll-viewport">
                  <Highlight
                    controlledItems
                    value={selectedId === null ? '' : String(selectedId)}
                    className="conversation-highlight"
                  >
                    <ItemGroup className="conversation-list">
                      {list.conversations.map(row => (
                        <HighlightItem key={row.id} value={String(row.id)}>
                          <Item
                            render={<button type="button" />}
                            size="sm"
                            variant="muted"
                            className="conversation-entry"
                            aria-pressed={selectedId === row.id}
                            onClick={() => setParams({ conversation: String(row.id) })}
                          >
                            <Avatar size="lg" className="conversation-avatar">
                              <AvatarFallback>{row.other_user.nickname.slice(0, 1)}</AvatarFallback>
                            </Avatar>
                            <ItemContent className="conversation-entry-content">
                              <div className="conversation-entry-top">
                                <strong>{row.other_user.nickname}</strong>
                                {!!row.unread_count && <span className="message-unread" aria-label={row.unread_count + ' 条未读消息'}>{row.unread_count > 99 ? '99+' : row.unread_count}</span>}
                                <time dateTime={row.last_message_at ?? row.updated_at}>
                                  {formatTime(row.last_message_at ?? row.updated_at)}
                                </time>
                              </div>
                              <div className="conversation-entry-item">
                                <span>{row.item.title}</span>
                                <Badge variant="outline">{contextLabel(row.context_type)}</Badge>
                              </div>
                              <small>{row.last_message?.content ?? '尚无消息'}</small>
                            </ItemContent>
                          </Item>
                        </HighlightItem>
                      ))}
                    </ItemGroup>
                  </Highlight>
                </ScrollArea>
              )}

              {!listLoading && !listError && list && list.total > list.page_size && (
                <div className="conversation-pagination">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage(value => Math.max(1, value - 1))}
                  >
                    上一页
                  </Button>
                  <span>{page} / {pageCount}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page >= pageCount}
                    onClick={() => setPage(value => Math.min(pageCount, value + 1))}
                  >
                    下一页
                  </Button>
                </div>
              )}
            </aside>

            <section className="chat-panel" aria-label="聊天内容">
              {selectedId ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mobile-conversation-back"
                    onClick={() => setParams({})}
                  >
                    <ArrowLeft size={16} />返回会话列表
                  </Button>

                  {loading && (
                    <div className="chat-loading" role="status" aria-label="正在加载消息">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-12 w-2/3" />
                      <Skeleton className="ml-auto h-12 w-1/2" />
                    </div>
                  )}

                  {active && !loading && (
                    <>
                      <header className="chat-heading">
                        <Avatar size="lg" className="chat-avatar">
                          <AvatarFallback>{active.other_user.nickname.slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <div className="chat-heading-copy">
                          <h2>{active.other_user.nickname}</h2>
                          <span>{contextLabel(active.context_type)}</span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={loading}
                          onClick={() => setRevision(value => value + 1)}
                        >
                          <RefreshCw size={15} />刷新
                        </Button>
                      </header>

                      <div className="chat-context">
                        <Item
                          render={<Link to={`/items/${active.item_id}`} />}
                          size="sm"
                          variant="outline"
                          className="chat-item-link"
                        >
                          <ItemMedia variant="image" className="chat-item-media">
                            {active.item.images[0]
                              ? <img src={imageUrl(active.item.images[0].url)} alt="" />
                              : <PackageOpen size={22} />}
                          </ItemMedia>
                          <ItemContent>
                            <ItemTitle>{active.item.title}</ItemTitle>
                            <ItemDescription>{activeSummary}</ItemDescription>
                          </ItemContent>
                          <ItemActions><ChevronRight size={17} /></ItemActions>
                        </Item>
                        {active.related_record_exists && (
                          <Link
                            to={tradeRecord ?? `/activity?tab=${active.context_type === 'sale_item' ? 'trades' : active.context_type === 'gift_item' ? 'gifts' : 'borrows'}`}
                            className="chat-related-record"
                          >
                            查看流通记录<ChevronRight size={14} />
                          </Link>
                        )}
                      </div>

                      {chatError && (
                        <Alert variant="destructive" className="chat-error">
                          <AlertTitle>消息更新失败</AlertTitle>
                          <AlertDescription>
                            {chatError}{paused && <span> 自动更新已暂停。</span>}
                            <Button variant="ghost" size="sm" onClick={() => setRevision(value => value + 1)}>重新加载</Button>
                          </AlertDescription>
                        </Alert>
                      )}

                      <ScrollArea
                        className="message-feed-scroll"
                        viewportRef={feed}
                        viewportProps={{
                          onScroll: event => {
                            const viewport = event.currentTarget
                            keepAtBottom.current =
                              viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80
                          },
                        }}
                      >
                        <div className="message-feed-content" aria-label="历史消息">
                          {hasOlder && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="load-older"
                              disabled={olderBusy}
                              onClick={() => void older()}
                            >
                              {olderBusy ? '正在加载…' : '加载更早消息'}
                            </Button>
                          )}
                          {messages.length === 0 && (
                            <div className="message-empty">
                              <MessageCircle size={24} strokeWidth={1.5} />
                              <p>还没有消息，发送第一句话吧。</p>
                            </div>
                          )}
                          {groups.map(group => (
                            <Fragment key={group.key}>
                              <div className="message-day">
                                <span>{group.label}</span>
                                <Separator />
                              </div>
                              <div className="message-stack">
                                {group.messages.map(message => {
                                  const own = state.user?.id === message.sender_id
                                  const business = businessMessageLink(message, active.item_id, own)
                                  return (
                                    <motion.article
                                      key={message.id}
                                      className={`message-row ${own ? 'own' : ''}`}
                                      aria-label={`消息 ${message.id}`}
                                      initial={{ opacity: 0, y: 4 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      transition={{ duration: .18 }}
                                    >
                                      <header>
                                        <span>{own ? '我' : active.other_user.nickname}</span>
                                        {business && <span>自动通知</span>}
                                        <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
                                        {!own && <ReportButton target="message" id={message.id} subject={message.content} menu />}
                                      </header>
                                      <p>{message.content}</p>
                                      {business && <Link to={business.to} className="message-business-link">
                                        {active.item.images[0]
                                          ? <img src={imageUrl(active.item.images[0].url)} alt="" />
                                          : <PackageOpen size={18} aria-hidden="true" />}
                                        <span><strong>{active.item.title}</strong><small>{business.action}</small></span>
                                        <ChevronRight size={16} aria-hidden="true" />
                                      </Link>}
                                    </motion.article>
                                  )
                                })}
                              </div>
                            </Fragment>
                          ))}
                        </div>
                      </ScrollArea>

                      {active.can_send === false ? <p className="message-chat-locked">物主同意借用后即可聊天。</p> : <form
                        className="message-composer"
                        onSubmit={event => {
                          event.preventDefault()
                          void send()
                        }}
                      >
                        <label htmlFor="message-content">消息内容</label>
                        <InputGroup className="message-composer-box">
                          <Textarea
                            id="message-content"
                            maxLength={1000}
                            value={draft}
                            disabled={sending}
                            onChange={event => setDraft(event.target.value)}
                            onKeyDown={event => {
                              if (
                                event.key === 'Enter'
                                && !event.shiftKey
                                && !event.nativeEvent.isComposing
                              ) {
                                event.preventDefault()
                                void send()
                              }
                            }}
                            placeholder="输入消息"
                          />
                          <div className="message-composer-toolbar">
                            <span className="message-count">{draft.length}/1000</span>
                            <InfoHint text="Enter 发送，Shift + Enter 换行；仅支持文字消息，最多 1000 字。" />
                            <Button type="submit" size="sm" disabled={sending || !draft.trim()}>
                              <Send size={15} />{sending ? '正在发送…' : '发送'}
                            </Button>
                          </div>
                        </InputGroup>
                      </form>}
                    </>
                  )}
                </>
              ) : (
                <Empty className="chat-empty">
                  <EmptyHeader>
                    <EmptyMedia variant="icon"><MessageCircle /></EmptyMedia>
                    <EmptyTitle>选择一个会话</EmptyTitle>
                  </EmptyHeader>
                  <EmptyContent>
                    <span>从左侧列表选择同学开始沟通</span>
                  </EmptyContent>
                </Empty>
              )}
            </section>
          </div>
        </Card>
      </main>
    </div>
  )
}
