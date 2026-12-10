import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthProvider } from './auth/AuthContext'
import type { Item } from './api/items'
import type { Trade } from './api/trades'
import { ItemDetailPage } from './pages/ItemDetailPage'
import { MyTradesPage } from './pages/MyTradesPage'

const timestamp = '2026-10-12T00:00:00Z'
const user = { id: 2, nickname: '当前同学', campus: '五山校区', student_no_masked: '***002', created_at: timestamp }
const item: Item = {
  id: 1, owner_id: 1, title: '课程相机', description: '课程使用', mode: 'sale', category: '数码配件', campus: '五山校区',
  price_cents: 1200, borrow_note: null, status: 'published', availability: 'available', interest_tags: [], images: [],
  owner: { id: 1, nickname: '卖家同学' }, created_at: timestamp, updated_at: timestamp,
}
const initialTrade: Trade = {
  id: 7, item_id: 1, buyer_id: 2, seller_id: 1, price_cents_snapshot: 1200, note: '周五交接', status: 'pending',
  fee_cents_snapshot: null, paid_at: null, shipped_at: null, received_at: null,
  after_sale_reason: null, after_sale_status: null, after_sale_requested_at: null, after_sale_resolved_at: null, refunded_at: null,
  buyer_confirmed_at: null, seller_confirmed_at: null, completed_at: null, created_at: timestamp, updated_at: timestamp,
  item: { id: 1, title: '课程相机', images: [] }, buyer: { id: 2, nickname: '当前同学' }, seller: { id: 1, nickname: '卖家同学' },
}
const fetchMock = vi.fn<typeof fetch>()
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const listing = (trades: Trade[]) => ({ trades, total: trades.length, page: 1, page_size: 20 })

function renderPage(path: string) {
  render(<MemoryRouter initialEntries={[path]}><AuthProvider><Routes>
    <Route path="/items/:id" element={<ItemDetailPage />} /><Route path="/my-trades" element={<MyTradesPage />} />
    <Route path="/activity" element={<MyTradesPage />} />
  </Routes></AuthProvider></MemoryRouter>)
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  fetchMock.mockImplementation(async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/auth/me')) return json(user)
    if (path.endsWith('/price-reference')) return json({ items: [], sample_count: 0, min_price_cents: null, max_price_cents: null })
    if (path === '/api/items/1') return json(item)
    if (path === '/api/trades/mine') return json(listing([initialTrade]))
    return json(initialTrade, 201)
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); fetchMock.mockReset() })

it('关闭模拟二维码后等待后端结果，只发送一次并进入待发货记录', async () => {
  let finish!: (response: Response) => void
  const original = fetchMock.getMockImplementation()!
  const paid: Trade = { ...initialTrade, status: 'paid', paid_at: timestamp }
  fetchMock.mockImplementation((url, options) => {
    if (String(url).endsWith('/simulated-payment')) return new Promise<Response>(resolve => { finish = resolve })
    if (String(url).includes('/trades/mine')) return Promise.resolve(json(listing([paid])))
    return original(url, options)
  })
  renderPage('/items/1')
  fireEvent.click(await screen.findByRole('button', { name: '付款' }))
  expect(await screen.findByAltText('模拟付款演示二维码')).toBeInTheDocument()
  const button = screen.getByRole('button', { name: '退出并完成模拟付款' })
  fireEvent.click(button); fireEvent.click(button)
  expect(button).toBeDisabled()
  const calls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/simulated-payment'))
  expect(calls).toHaveLength(1)
  expect(calls[0][1]).toEqual(expect.objectContaining({ method: 'POST', credentials: 'include', body: JSON.stringify({ price_cents: 1200 }) }))
  expect(screen.queryByText('模拟付款成功。')).not.toBeInTheDocument()
  finish(json(paid))
  expect(await screen.findByText('模拟付款成功。')).toBeInTheDocument()
  const trade = await screen.findByRole('article', { name: '交易 7' })
  expect(within(trade).getByText('等待卖家发货')).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('record_id=7'))).toBe(true)
})

it('模拟付款失败会显示错误，保留重试或返回入口', async () => {
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url, options) => String(url).endsWith('/simulated-payment')
    ? Promise.resolve(json({ detail: '商品已不可购买，请刷新后重试。' }, 409)) : original(url, options))
  renderPage('/items/1')
  fireEvent.click(await screen.findByRole('button', { name: '付款' }))
  fireEvent.click(screen.getByRole('button', { name: '退出并完成模拟付款' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('商品已不可购买')
  expect(screen.getByRole('button', { name: '重试付款' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: '返回' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('卖出视图能接受和拒绝申请，并刷新状态', async () => {
  let trades = [7, 8].map(id => ({ ...initialTrade, id, seller_id: 2, buyer_id: 3, buyer: { id: 3, nickname: '买家同学' }, seller: { id: 2, nickname: '当前同学' } }))
  fetchMock.mockImplementation(async url => {
    const parsed = new URL(String(url))
    if (parsed.pathname.endsWith('/auth/me')) return json(user)
    if (parsed.pathname === '/api/trades/mine') return json(listing(parsed.searchParams.get('role') === 'seller' ? trades : []))
    const match = parsed.pathname.match(/\/trades\/(\d+)\/(accept|reject)/)
    if (match) {
      const id = Number(match[1]); trades = trades.map(trade => trade.id === id ? { ...trade, status: match[2] === 'accept' ? 'reserved' : 'rejected' } : trade)
      return json(trades.find(trade => trade.id === id))
    }
    return json({})
  })
  renderPage('/my-trades')
  fireEvent.click(screen.getByRole('tab', { name: '我卖出的' }))
  const first = await screen.findByRole('article', { name: '交易 7' })
  expect(within(first).getByText('对方：买家同学')).toBeInTheDocument()
  fireEvent.click(within(first).getByRole('button', { name: '接受申请' }))
  await waitFor(() => expect(within(screen.getByRole('article', { name: '交易 7' })).getByText('待支付')).toBeInTheDocument())
  expect(screen.getByText(/已预留，等待买家模拟付款/)).toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('article', { name: '交易 8' })).getByRole('button', { name: '拒绝申请' }))
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('拒绝这次购买申请？')
  fireEvent.click(screen.getByRole('button', { name: '确认拒绝' }))
  await waitFor(() => expect(within(screen.getByRole('article', { name: '交易 8' })).getByText('已拒绝')).toBeInTheDocument())
})

it('已售出详情不再提供购买按钮', async () => {
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url, options) => String(url).endsWith('/items/1') ? Promise.resolve(json({ ...item, availability: 'sold' })) : original(url, options))
  renderPage('/items/1')
  expect(await screen.findByText('已售出')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '付款' })).not.toBeInTheDocument()
})
