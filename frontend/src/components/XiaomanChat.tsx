import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Grip, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import { errorMessage } from '../api/client'
import { xiaomanApi } from '../api/xiaoman'
import type { ChatTurn, XiaomanUsage } from '../api/xiaoman'
import { useAuth } from '../auth/AuthContext'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Textarea } from './ui/textarea'
import './xiaoman-chat.css'

const QUESTIONS = ['给我推荐今天的平台精选好物', '检查我的物品的发布状态', '给我介绍如何使用本平台']
type WindowBox = { x: number; y: number; width: number; height: number }
type PointerStart = { id: number; x: number; y: number; box: WindowBox }

function fitBox(box: WindowBox): WindowBox {
  const maxWidth = Math.max(280, window.innerWidth - 16)
  const maxHeight = Math.max(320, window.innerHeight - 16)
  const width = Math.min(Math.max(box.width, Math.min(320, maxWidth)), maxWidth)
  const height = Math.min(Math.max(box.height, Math.min(360, maxHeight)), maxHeight)
  return { width, height, x: Math.min(Math.max(box.x, 8), Math.max(8, window.innerWidth - width - 8)), y: Math.min(Math.max(box.y, 8), Math.max(8, window.innerHeight - height - 8)) }
}
function initialBox(): WindowBox {
  const width = Math.min(440, window.innerWidth - 16)
  const height = Math.min(650, window.innerHeight - 16)
  return fitBox({ width, height, x: (window.innerWidth - width) / 2, y: (window.innerHeight - height) / 2 })
}

export function XiaomanChat({ open, onOpenChange, onClosed }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onClosed?: () => void
}) {
  const { state } = useAuth()
  const userId = state.status === 'authenticated' ? state.user.id : null
  const [usage, setUsage] = useState<XiaomanUsage | null>(null)
  const [messages, setMessages] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [box, setBox] = useState<WindowBox>(initialBox)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const dragStart = useRef<PointerStart | null>(null)
  const resizeStart = useRef<PointerStart | null>(null)

  useEffect(() => { setMessages([]); setUsage(null) }, [userId])
  useEffect(() => {
    if (!open || userId === null) return
    let active = true
    setLoading(true); setError('')
    void xiaomanApi.usage().then(value => { if (active) setUsage(value) })
      .catch(failure => { if (active) setError(errorMessage(failure)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, userId])
  useEffect(() => { bottomRef.current?.scrollIntoView?.({ block: 'end' }) }, [messages, busy])
  useEffect(() => {
    const onResize = () => setBox(current => fitBox(current))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, a, input, textarea')) return
    dragStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, box }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }
  const drag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    if (start?.id === event.pointerId) setBox(fitBox({ ...start.box, x: start.box.x + event.clientX - start.x, y: start.box.y + event.clientY - start.y }))
  }
  const beginResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    resizeStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, box }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }
  const resize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resizeStart.current
    if (start?.id === event.pointerId) setBox(fitBox({ ...start.box, width: start.box.width + event.clientX - start.x, height: start.box.height + event.clientY - start.y }))
  }
  const send = async () => {
    const question = draft.trim()
    if (!question || busy || !usage?.configured || !usage.remaining || userId === null) return
    const history = messages.slice(-10)
    setDraft(''); setMessages(current => [...current, { role: 'user', content: question }])
    setBusy(true); setError('')
    try {
      const result = await xiaomanApi.chat(question, history)
      setMessages(current => [...current, { role: 'assistant', content: result.reply }])
      setUsage(current => current ? { ...current, used: current.limit - result.remaining, remaining: result.remaining } : current)
    } catch (failure) {
      setError(errorMessage(failure))
      setMessages(current => current.at(-1)?.role === 'user' && current.at(-1)?.content === question ? current.slice(0, -1) : current)
      setDraft(question)
    } finally { setBusy(false) }
  }

  return <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={isOpen => { if (!isOpen) onClosed?.() }}>
    <DialogContent className="xiaoman-chat-dialog translate-x-0 translate-y-0" showCloseButton={false} style={{ left: box.x, top: box.y, width: box.width, height: box.height, translate: 'none' }}>
      <DialogHeader className="xiaoman-chat-header" title="按住拖动对话窗口" onPointerDown={beginDrag} onPointerMove={drag} onPointerUp={() => { dragStart.current = null }} onPointerCancel={() => { dragStart.current = null }}>
        <div className="xiaoman-chat-heading"><span className="xiaoman-chat-avatar" aria-hidden="true"><img src="/xiaoman/black-ball-body.png" alt="" /><i /><i /></span><div><DialogTitle>小满对话</DialogTitle><DialogDescription>华园易享 · 使用帮助</DialogDescription></div></div>
        <div className="xiaoman-chat-header-actions">{usage?.configured && <span className="xiaoman-chat-quota">今日剩余 {usage.remaining} 次</span>}<Button variant="ghost" size="icon-sm" aria-label="关闭小满对话" onClick={() => onOpenChange(false)}><X /></Button></div>
      </DialogHeader>
      <div className="xiaoman-chat-messages" aria-live="polite">
        <div className="xiaoman-chat-intro"><span className="xiaoman-chat-intro-icon"><MessageCircle /></span><strong>你好，我是小满</strong></div>
        {userId === null ? <div className="xiaoman-chat-connect"><p>登录后与小满聊天。</p><Link to="/login" onClick={() => onOpenChange(false)}>前往登录</Link></div> : loading ? <p className="xiaoman-chat-connect">正在连接小满…</p> : !usage?.configured ? <p className="xiaoman-chat-connect">小满暂时无法使用。</p> : usage.remaining === 0 && messages.length === 0 ? <p className="xiaoman-chat-connect">今天的提问次数已用完。</p> : messages.length === 0 ? <div className="xiaoman-chat-suggestions">{QUESTIONS.map(question => <button type="button" key={question} onClick={() => { setDraft(question); inputRef.current?.focus() }}><Sparkles size={14} />{question}</button>)}</div> : null}
        {messages.map((turn, index) => <div key={index} className={'xiaoman-chat-turn ' + (turn.role === 'user' ? 'is-user' : 'is-assistant')}><span className="xiaoman-chat-turn-label">{turn.role === 'user' ? '我' : '小满'}</span>{turn.role === 'user' ? <p>{turn.content}</p> : <div className="xiaoman-chat-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={['img']}>{turn.content}</ReactMarkdown></div>}</div>)}
        {busy && <p className="xiaoman-chat-typing">小满正在想…</p>}
        <div ref={bottomRef} />
      </div>
      <form className="xiaoman-chat-composer" onSubmit={event => { event.preventDefault(); void send() }}><label className="sr-only" htmlFor="xiaoman-question">问小满</label><Textarea id="xiaoman-question" ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() } }} placeholder="问问小满…" maxLength={1200} disabled={!usage?.configured || !usage.remaining || userId === null || busy} /><Button type="submit" size="icon" aria-label="发送给小满" disabled={!draft.trim() || !usage?.configured || !usage.remaining || userId === null || busy}><Send /></Button></form>
      {error && <p className="xiaoman-chat-feedback is-error" role="alert">{error}</p>}
      <button className="xiaoman-chat-resize" type="button" aria-label="调整小满对话窗口大小" title="拖动调整窗口大小" onPointerDown={beginResize} onPointerMove={resize} onPointerUp={() => { resizeStart.current = null }} onPointerCancel={() => { resizeStart.current = null }}><Grip size={15} /></button>
    </DialogContent>
  </Dialog>
}
