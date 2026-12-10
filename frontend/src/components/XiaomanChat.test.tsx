import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { XiaomanPet } from './XiaomanPet'

const fetchMock = vi.fn<typeof fetch>()
let loggedIn = true

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  loggedIn = true
  fetchMock.mockImplementation(async (url, init) => {
    const path = String(url)
    if (path.endsWith('/auth/me')) return loggedIn ? json({ id: 7, nickname: '小满同学', campus: '五山校区', created_at: '2026-10-12T00:00:00Z', student_no_masked: '***1234' }) : json({ detail: '登录已失效' }, 401)
    if (path.endsWith('/xiaoman/settings') && init?.method === 'PUT') return json({ configured: true, model: 'deepseek-flash' })
    if (path.endsWith('/xiaoman/settings')) return json({ configured: false, model: 'deepseek-flash' })
    if (path.endsWith('/xiaoman/settings/test')) return json({ connected: true })
    if (path.endsWith('/xiaoman/chat')) return json({ reply: '进入我的流通，可以查看借还进度。' })
    throw new Error('Unexpected request: ' + path)
  })
  vi.stubGlobal('fetch', fetchMock)
  window.localStorage.clear()
})

afterEach(() => { vi.unstubAllGlobals(); fetchMock.mockReset() })

function renderPet() {
  render(<MemoryRouter><AuthProvider><XiaomanPet /></AuthProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /小满，点击打开/ }))
  fireEvent.click(screen.getByRole('button', { name: '和小满聊聊' }))
}

it('opens chat from Xiaoman, saves the key without displaying it, and sends a product question', async () => {
  renderPet()
  expect(await screen.findByRole('heading', { name: '小满对话' })).toBeInTheDocument()
  await screen.findByText('先在设置中填写你的 DeepSeek API Key。')
  fireEvent.click(screen.getByRole('button', { name: '打开小满设置' }))
  expect(screen.getByRole('heading', { name: '小满设置' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('DeepSeek API Key'), { target: { value: 'test-deepseek-key-123456' } })
  fireEvent.click(screen.getByRole('button', { name: '保存设置' }))
  await screen.findByText('设置已保存，可以开始和小满聊天。')
  expect(screen.getByLabelText('DeepSeek API Key')).toHaveValue('')
  fireEvent.click(screen.getByRole('button', { name: '测试连接' }))
  await screen.findByText('连接成功，小满可以回答了。')
  fireEvent.click(screen.getByRole('button', { name: '返回小满对话' }))
  fireEvent.change(screen.getByLabelText('问小满'), { target: { value: '我的借还在哪？' } })
  fireEvent.click(screen.getByRole('button', { name: '发送给小满' }))
  await screen.findByText('进入我的流通，可以查看借还进度。')
  const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/xiaoman/chat'))
  expect(JSON.parse(String(request?.[1]?.body))).toEqual({ message: '我的借还在哪？', history: [] })
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()
})

it('shows a login route instead of sending chat requests for an anonymous visitor', async () => {
  loggedIn = false
  renderPet()
  expect(await screen.findByText('登录后可以连接 DeepSeek，与小满聊天。')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '前往登录' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('button', { name: '发送给小满' })).toBeDisabled()
  await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/xiaoman/chat'))).toHaveLength(0))
})

it('moves and resizes the chat window without losing its controls', async () => {
  renderPet()
  const dialog = await screen.findByRole('dialog')
  const header = dialog.querySelector('.xiaoman-chat-header') as HTMLElement
  const initialX = parseFloat(dialog.style.left)
  const initialY = parseFloat(dialog.style.top)
  fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 120, clientY: 100 })
  fireEvent.pointerMove(header, { pointerId: 1, clientX: 180, clientY: 140 })
  fireEvent.pointerUp(header, { pointerId: 1 })
  expect(parseFloat(dialog.style.left)).toBe(initialX + 60)
  expect(parseFloat(dialog.style.top)).toBe(initialY + 40)

  const handle = screen.getByRole('button', { name: '调整小满对话窗口大小' })
  const initialWidth = parseFloat(dialog.style.width)
  const initialHeight = parseFloat(dialog.style.height)
  fireEvent.pointerDown(handle, { button: 0, pointerId: 2, clientX: 500, clientY: 500 })
  fireEvent.pointerMove(handle, { pointerId: 2, clientX: 560, clientY: 550 })
  fireEvent.pointerUp(handle, { pointerId: 2 })
  expect(parseFloat(dialog.style.width)).toBe(initialWidth + 60)
  expect(parseFloat(dialog.style.height)).toBe(initialHeight + 50)
  expect(screen.getByRole('button', { name: '关闭小满对话' })).toBeInTheDocument()
})
