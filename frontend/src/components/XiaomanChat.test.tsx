import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { XiaomanPet } from './XiaomanPet'

const fetchMock = vi.fn<typeof fetch>()
let loggedIn = true
let chatReply = '进入我的流通，可以查看借还进度。'
let remaining = 2

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  loggedIn = true; remaining = 2
  chatReply = '进入我的流通，可以查看借还进度。'
  fetchMock.mockImplementation(async url => {
    const path = String(url)
    if (path.endsWith('/auth/me')) return loggedIn ? json({ id: 7, nickname: '小满同学', campus: '五山校区', created_at: '2026-10-12T00:00:00Z', student_no_masked: '***1234' }) : json({ detail: '登录已失效' }, 401)
    if (path.endsWith('/xiaoman/usage')) return json({ configured: true, used: 2 - remaining, limit: 2, remaining })
    if (path.endsWith('/xiaoman/chat')) return json({ reply: chatReply, remaining: --remaining })
    throw new Error('Unexpected request: ' + path)
  })
  vi.stubGlobal('fetch', fetchMock)
  window.localStorage.clear()
})
afterEach(() => { vi.unstubAllGlobals(); fetchMock.mockReset() })

async function renderPet() {
  render(<MemoryRouter><AuthProvider><XiaomanPet /></AuthProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /小满，单击打开/ }))
  fireEvent.click(screen.getByRole('button', { name: '聊天' }))
  await screen.findByRole('dialog', {}, { timeout: 5000 })
}

it('uses the system service and shows three prompts and remaining uses', async () => {
  await renderPet()
  expect(await screen.findByText('今日剩余 2 次')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '给我推荐今天的平台精选好物' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '检查我的物品的发布状态' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '给我介绍如何使用本平台' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('问小满'), { target: { value: '我的借还在哪？' } })
  fireEvent.click(screen.getByRole('button', { name: '发送给小满' }))
  await screen.findByText('进入我的流通，可以查看借还进度。')
  expect(screen.getByText('今日剩余 1 次')).toBeInTheDocument()
  const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/xiaoman/chat'))
  expect(JSON.parse(String(request?.[1]?.body))).toEqual({ message: '我的借还在哪？', history: [] })
})

it('shows a login route for an anonymous visitor', async () => {
  loggedIn = false
  await renderPet()
  expect(await screen.findByText('登录后与小满聊天。')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '前往登录' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('button', { name: '发送给小满' })).toBeDisabled()
  await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/xiaoman/chat'))).toHaveLength(0))
})

it('renders Markdown without raw HTML', async () => {
  chatReply = '**借还流程**\n\n1. 申请借用\n2. 双方确认\n\n| 状态 | 操作 |\n| --- | --- |\n| 待归还 | 确认归还 |\n\n<img src="https://example.com/x.png" />'
  await renderPet()
  await screen.findByText('今日剩余 2 次')
  fireEvent.change(screen.getByLabelText('问小满'), { target: { value: '借还流程？' } })
  fireEvent.click(screen.getByRole('button', { name: '发送给小满' }))
  const heading = await screen.findByText('借还流程')
  expect(heading.tagName).toBe('STRONG')
  expect(screen.getByText('申请借用').closest('li')).toBeInTheDocument()
  expect(screen.getByText('待归还').closest('table')).toBeInTheDocument()
  expect(document.querySelector('.xiaoman-chat-markdown img')).toBeNull()
})

it('moves and resizes the chat window', async () => {
  await renderPet()
  const dialog = await screen.findByRole('dialog')
  const header = dialog.querySelector('.xiaoman-chat-header') as HTMLElement
  const x = parseFloat(dialog.style.left), y = parseFloat(dialog.style.top)
  fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 120, clientY: 100 })
  fireEvent.pointerMove(header, { pointerId: 1, clientX: 180, clientY: 140 })
  fireEvent.pointerUp(header, { pointerId: 1 })
  expect(parseFloat(dialog.style.left)).toBe(x + 60)
  expect(parseFloat(dialog.style.top)).toBe(y + 40)
  const handle = screen.getByRole('button', { name: '调整小满对话窗口大小' })
  const width = parseFloat(dialog.style.width), height = parseFloat(dialog.style.height)
  fireEvent.pointerDown(handle, { button: 0, pointerId: 2, clientX: 500, clientY: 500 })
  fireEvent.pointerMove(handle, { pointerId: 2, clientX: 560, clientY: 550 })
  fireEvent.pointerUp(handle, { pointerId: 2 })
  expect(parseFloat(dialog.style.width)).toBe(width + 60)
  expect(parseFloat(dialog.style.height)).toBe(height + 50)
})
