import { forwardRef, useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { xiaomanApi } from '../api/xiaoman'
import type { ChatTurn, XiaomanModel, XiaomanSettings } from '../api/xiaoman'
import { useAuth } from '../auth/AuthContext'
import './xiaoman-chat.css'

// These small local controls match this project's native button and form style.
const ArrowLeft = () => <span aria-hidden="true">←</span>
const Eye = () => <span aria-hidden="true">◎</span>
const EyeOff = () => <span aria-hidden="true">◉</span>
const MessageCircle = () => <span aria-hidden="true">✦</span>
const Send = () => <span aria-hidden="true">➤</span>
const Settings2 = () => <span aria-hidden="true">⚙</span>
const Sparkles = (_props: { size?: number }) => <span aria-hidden="true">✦</span>
const Trash2 = () => <span aria-hidden="true">×</span>
const X = () => <span aria-hidden="true">×</span>
function Button({ variant = 'default', size, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string }) {
  return <button className={'xiaoman-chat-button is-' + variant + (size ? ' is-' + size : '') + ' ' + className} {...props} />
}
function Dialog({ open, children }: { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  return open ? <div className="xiaoman-chat-overlay">{children}</div> : null
}
function DialogContent({ className = '', showCloseButton: _showCloseButton, ...props }: HTMLAttributes<HTMLElement> & { showCloseButton?: boolean }) {
  return <section className={className} role="dialog" aria-modal="true" aria-labelledby="xiaoman-chat-title" {...props} />
}
function DialogHeader(props: HTMLAttributes<HTMLElement>) { return <header {...props} /> }
function DialogTitle(props: HTMLAttributes<HTMLHeadingElement>) { return <h2 id="xiaoman-chat-title" data-slot="dialog-title" {...props} /> }
function DialogDescription(props: HTMLAttributes<HTMLParagraphElement>) { return <p data-slot="dialog-description" {...props} /> }
function Input(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} /> }
const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>((props, ref) => <textarea ref={ref} {...props} />)

const QUESTIONS = ['如何发布一件物品？', '借还流程是怎样的？', '免费转赠和借用有什么区别？']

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

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onOpenChange(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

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
    <DialogContent className="xiaoman-chat-dialog" showCloseButton={false}>
      <DialogHeader className="xiaoman-chat-header">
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
        <select id="xiaoman-model" value={model} onChange={event => setModel(event.target.value as XiaomanModel)}><option value="deepseek-flash">DeepSeek Flash</option><option value="deepseek-v4-pro">DeepSeek V4 Pro</option></select>
        <p className="xiaoman-chat-hint">密钥保存在本机应用数据目录，仅供当前账号使用；发送的问题和最近对话会交给 DeepSeek。小满不会自动读取你的个人记录。</p>
        <div className="xiaoman-chat-settings-actions"><Button type="button" disabled={busy || loading || (!settings?.configured && !apiKey.trim())} onClick={() => void save()}>{busy ? '请稍候…' : '保存设置'}</Button><Button type="button" variant="outline" disabled={busy || !settings?.configured} onClick={() => void testConnection()}>测试连接</Button></div>
        {settings?.configured && <Button className="xiaoman-chat-remove" type="button" variant="ghost" disabled={busy} onClick={() => void remove()}><Trash2 />移除 API Key</Button>}
      </div> : <>
        <div className="xiaoman-chat-messages" aria-live="polite">
          <div className="xiaoman-chat-intro"><span className="xiaoman-chat-intro-icon"><MessageCircle /></span><strong>你好，我是小满</strong><p>可以问我华园易享的发布、借还和转赠流程。</p></div>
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
    </DialogContent>
  </Dialog>
}
