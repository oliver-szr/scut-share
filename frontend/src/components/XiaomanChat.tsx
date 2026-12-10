import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, Grip, MessageCircle, Send, Settings2, Sparkles, Trash2, X } from 'lucide-react'
import { errorMessage } from '../api/client'
import { xiaomanApi } from '../api/xiaoman'
import type { ChatTurn, XiaomanModel, XiaomanSettings } from '../api/xiaoman'
import { useAuth } from '../auth/AuthContext'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Textarea } from './ui/textarea'
import './xiaoman-chat.css'

const QUESTIONS = ['我上架了什么物品？', '我的借还现在是什么状态？', '如何发布一件物品？']
type WindowBox = { x: number; y: number; width: number; height: number }
type PointerStart = { id: number; x: number; y: number; box: WindowBox }

function fitBox(box: WindowBox): WindowBox {
  const maxWidth = Math.max(280, window.innerWidth - 16)
  const maxHeight = Math.max(320, window.innerHeight - 16)
  const width = Math.min(Math.max(box.width, Math.min(320, maxWidth)), maxWidth)
  const height = Math.min(Math.max(box.height, Math.min(360, maxHeight)), maxHeight)
  return { width, height,
    x: Math.min(Math.max(box.x, 8), Math.max(8, window.innerWidth - width - 8)),
    y: Math.min(Math.max(box.y, 8), Math.max(8, window.innerHeight - height - 8)) }
}

function initialBox(): WindowBox {
  const width = Math.min(440, window.innerWidth - 16)
  const height = Math.min(650, window.innerHeight - 16)
  return fitBox({ width, height, x: (window.innerWidth - width) / 2, y: (window.innerHeight - height) / 2 })
}

export function XiaomanChat({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { state } = useAuth()
  const userId = state.status === 'authenticated' ? state.user.id : null
  const [view, setView] = useState<'chat' | 'settings'>('chat')
  const [settings, setSettings] = useState<XiaomanSettings | null>(null)
  const [model, setModel] = useState<XiaomanModel>('deepseek-flash')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [messages, setMessages] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [box, setBox] = useState<WindowBox>(initialBox)
  const dragStart = useRef<PointerStart | null>(null)
  const resizeStart = useRef<PointerStart | null>(null)

  useEffect(() => {
    const onResize = () => setBox(current => fitBox(current))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, a, input, select, textarea')) return
    dragStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, box }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }
  const drag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    if (start?.id !== event.pointerId) return
    setBox(fitBox({ ...start.box, x: start.box.x + event.clientX - start.x, y: start.box.y + event.clientY - start.y }))
  }
  const beginResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    resizeStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, box }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }
  const resize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resizeStart.current
    if (start?.id !== event.pointerId) return
    setBox(fitBox({ ...start.box, width: start.box.width + event.clientX - start.x,
      height: start.box.height + event.clientY - start.y }))
  }

  useEffect(() => { setMessages([]); setSettings(null); setApiKey('') }, [userId])

  useEffect(() => {
    if (!open || userId === null) return
    let active = true
    setLoading(true)
    setError('')
    void xiaomanApi.settings().then(value => {
      if (active) { setSettings(value); setModel(value.model) }
    }).catch(failure => { if (active) setError(errorMessage(failure)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, userId])

  useEffect(() => { bottomRef.current?.scrollIntoView?.({ block: 'end' }) }, [messages, busy, view])

  const close = (next: boolean) => {
    if (!next) { setView('chat'); setError(''); setNotice('') }
    onOpenChange(next)
  }

  const send = async () => {
    const question = draft.trim()
    if (!question || busy || !settings?.configured || userId === null) return
    const history = messages.slice(-10)
    setDraft('')
    setMessages(current => [...current, { role: 'user', content: question }])
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await xiaomanApi.chat(question, history)
      setMessages(current => [...current, { role: 'assistant', content: result.reply }])
    } catch (failure) {
      setError(errorMessage(failure))
      setMessages(current => current.at(-1)?.role === 'user' && current.at(-1)?.content === question
        ? current.slice(0, -1)
        : current)
      setDraft(question)
    } finally { setBusy(false) }
  }

  const save = async () => {
    if (busy || (!settings?.configured && !apiKey.trim())) return
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await xiaomanApi.saveSettings(model, apiKey.trim() || undefined)
      setSettings(result); setApiKey(''); setShowKey(false)
      setNotice('设置已保存，可以开始和小满聊天。')
    } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }

  const remove = async () => {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await xiaomanApi.deleteSettings()
      setSettings({ configured: false, model: 'deepseek-flash' })
      setModel('deepseek-flash'); setApiKey('')
      setNotice('已移除当前账号的 API Key。')
    } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }

  const testConnection = async () => {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await xiaomanApi.testConnection()
      setNotice('连接成功，小满可以回答了。')
    } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }

  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="xiaoman-chat-dialog translate-x-0 translate-y-0" showCloseButton={false} style={{ left: box.x, top: box.y, width: box.width, height: box.height, translate: 'none' }}>
      <DialogHeader className="xiaoman-chat-header" title="按住这里拖动小满对话窗口" onPointerDown={beginDrag} onPointerMove={drag} onPointerUp={() => { dragStart.current = null }} onPointerCancel={() => { dragStart.current = null }}>
        <div className="xiaoman-chat-heading">
          {view === 'settings' ? <Button variant="ghost" size="icon-sm" aria-label="返回小满对话" onClick={() => { setView('chat'); setError(''); setNotice('') }}><ArrowLeft /></Button> : <span className="xiaoman-chat-avatar" aria-hidden="true"><img src="/xiaoman/black-ball-body.png" alt="" /><i /><i /></span>}
          <div><DialogTitle>{view === 'settings' ? '小满设置' : '小满对话'}</DialogTitle><DialogDescription>{view === 'settings' ? '连接 DeepSeek API' : '华园易享 · 使用帮助'}</DialogDescription></div>
        </div>
        <div className="xiaoman-chat-header-actions">
          {view === 'chat' && userId !== null && <Button variant="ghost" size="icon-sm" aria-label="打开小满设置" onClick={() => { setView('settings'); setError(''); setNotice('') }}><Settings2 /></Button>}
          <Button variant="ghost" size="icon-sm" aria-label="关闭小满对话" onClick={() => close(false)}><X /></Button>
        </div>
      </DialogHeader>

      {view === 'settings' ? <div className="xiaoman-chat-settings">
        <div className="xiaoman-chat-status"><span className={settings?.configured ? 'xiaoman-status-dot is-ready' : 'xiaoman-status-dot'} />{loading ? '正在读取设置…' : settings?.configured ? '当前账号已配置 API Key' : '尚未配置 API Key'}</div>
        <label htmlFor="xiaoman-api-key">DeepSeek API Key</label>
        <div className="xiaoman-chat-key-field"><Input id="xiaoman-api-key" type={showKey ? 'text' : 'password'} value={apiKey} onChange={event => setApiKey(event.target.value)} autoComplete="off" placeholder={settings?.configured ? '留空则沿用已保存的密钥' : '输入你的 API Key'} maxLength={256} /><Button variant="ghost" size="icon-sm" type="button" aria-label={showKey ? '隐藏 API Key' : '显示 API Key'} onClick={() => setShowKey(value => !value)}>{showKey ? <EyeOff /> : <Eye />}</Button></div>
        <label htmlFor="xiaoman-model">模型</label>
        <Select value={model} onValueChange={value => { if (value === 'deepseek-flash' || value === 'deepseek-v4-pro') setModel(value) }}><SelectTrigger id="xiaoman-model" className="w-full"><SelectValue>{model === 'deepseek-flash' ? 'DeepSeek Flash' : 'DeepSeek V4 Pro'}</SelectValue></SelectTrigger><SelectContent><SelectItem value="deepseek-flash">DeepSeek Flash</SelectItem><SelectItem value="deepseek-v4-pro">DeepSeek V4 Pro</SelectItem></SelectContent></Select>
        <p className="xiaoman-chat-hint">密钥保存在本机应用数据目录。提问时，你的问题、最近对话，以及当前账号的物品、借还、交易和转赠摘要会发送给 DeepSeek；不包含学号和站内聊天内容。</p>
        <div className="xiaoman-chat-settings-actions"><Button type="button" disabled={busy || loading || (!settings?.configured && !apiKey.trim())} onClick={() => void save()}>{busy ? '请稍候…' : '保存设置'}</Button><Button type="button" variant="outline" disabled={busy || !settings?.configured} onClick={() => void testConnection()}>测试连接</Button></div>
        {settings?.configured && <Button className="xiaoman-chat-remove" type="button" variant="ghost" disabled={busy} onClick={() => void remove()}><Trash2 />移除 API Key</Button>}
      </div> : <>
        <div className="xiaoman-chat-messages" aria-live="polite">
          <div className="xiaoman-chat-intro"><span className="xiaoman-chat-intro-icon"><MessageCircle /></span><strong>你好，我是小满</strong><p>可以问我使用流程；登录后也能查询你的上架物品和流通状态。</p></div>
          {userId === null ? <div className="xiaoman-chat-connect"><p>登录后可以连接 DeepSeek，与小满聊天。</p><Link to="/login" onClick={() => close(false)}>前往登录</Link></div> : loading ? <p className="xiaoman-chat-connect">正在检查小满的设置…</p> : !settings?.configured ? <div className="xiaoman-chat-connect"><p>先在设置中填写你的 DeepSeek API Key。</p><Button variant="outline" onClick={() => setView('settings')}><Settings2 />打开设置</Button></div> : messages.length === 0 ? <div className="xiaoman-chat-suggestions">{QUESTIONS.map(question => <button type="button" key={question} onClick={() => { setDraft(question); inputRef.current?.focus() }}><Sparkles size={14} />{question}</button>)}</div> : null}
          {messages.map((turn, index) => <div key={index} className={'xiaoman-chat-turn ' + (turn.role === 'user' ? 'is-user' : 'is-assistant')}><span className="xiaoman-chat-turn-label">{turn.role === 'user' ? '我' : '小满'}</span><p>{turn.content}</p></div>)}
          {busy && view === 'chat' && <p className="xiaoman-chat-typing">小满正在想…</p>}
          <div ref={bottomRef} />
        </div>
        <form className="xiaoman-chat-composer" onSubmit={event => { event.preventDefault(); void send() }}>
          <label className="sr-only" htmlFor="xiaoman-question">问小满</label>
          <Textarea id="xiaoman-question" ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() } }} placeholder="问问小满如何使用华园易享…" maxLength={1200} disabled={!settings?.configured || userId === null || busy} />
          <Button type="submit" size="icon" aria-label="发送给小满" disabled={!draft.trim() || !settings?.configured || userId === null || busy}><Send /></Button>
        </form>
      </>}
      {(error || notice) && <p className={'xiaoman-chat-feedback ' + (error ? 'is-error' : '')} role={error ? 'alert' : 'status'}>{error || notice}</p>}
      <button className="xiaoman-chat-resize" type="button" aria-label="调整小满对话窗口大小" title="拖动调整窗口大小" onPointerDown={beginResize} onPointerMove={resize} onPointerUp={() => { resizeStart.current = null }} onPointerCancel={() => { resizeStart.current = null }}><Grip size={15} /></button>
    </DialogContent>
  </Dialog>
}
