import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './auth/AuthContext'
import AppRoutes from './AppRoutes'
import type { Item } from './api/items'
import type { Trade } from './api/trades'
import { WorkbenchPage } from './pages/WorkbenchPage'

const timestamp = '2026-12-09T08:00:00Z'
const currentUser = {
  id: 2,
  nickname: '当前同学',
  campus: '五山校区',
  student_no_masked: '***002',
  created_at: timestamp,
}

const item: Item = {
  id: 1,
  owner_id: 1,
  title: '课程相机',
  description: '课程使用',
  mode: 'sale',
  category: '数码配件',
  campus: '五山校区',
  price_cents: 1200,
  borrow_note: null,
  status: 'published',
  availability: 'reserved',
  interest_tags: [],
  images: [{ id: 1, url: '/api/items/images/camera.jpg', content_type: 'image/jpeg' }],
  owner: { id: 1, nickname: '卖家同学' },
  created_at: timestamp,
  updated_at: timestamp,
}

const pendingTrade: Trade = {
  id: 7,
  item_id: 1,
  buyer_id: 2,
  seller_id: 1,
  price_cents_snapshot: 1200,
  note: '周五下午在图书馆门口交接',
  status: 'pending',
  fee_cents_snapshot: null, paid_at: null, shipped_at: null, received_at: null,
  after_sale_reason: null, after_sale_status: null, after_sale_requested_at: null, after_sale_resolved_at: null, refunded_at: null,
  buyer_confirmed_at: null,
  seller_confirmed_at: null,
  completed_at: null,
  created_at: timestamp,
  updated_at: timestamp,
  item: { id: 1, title: item.title, images: item.images },
  buyer: { id: 2, nickname: '当前同学' },
  seller: { id: 1, nickname: '卖家同学' },
}

const fetchMock = vi.fn<typeof fetch>()
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const listing = (trades: Trade[]) => ({
  trades,
  total: trades.length,
  page: 1,
  page_size: 20,
})

function renderWorkbench(path = '/activity?tab=trades&role=seller') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/activity" element={<WorkbenchPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

function sellerTrade(): Trade {
  return {
    ...pendingTrade,
    buyer: { id: 3, nickname: '买家同学' },
    seller: { id: 2, nickname: '当前同学' },
  }
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async url => {
    const parsed = new URL(String(url))
    if (parsed.pathname.endsWith('/auth/me')) return json(currentUser)
    if (parsed.pathname === '/api/trades/mine') {
      return json(listing(parsed.searchParams.get('role') === 'seller' ? [sellerTrade()] : []))
    }
    return json({})
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('我的流通工作台', () => {
  it('提供四个业务标签，并从 URL 恢复角色与选中标签', async () => {
    renderWorkbench()

    expect(screen.getByRole('heading', { level: 1, name: '我的流通' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '二手交易' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '免费借还' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '免费转赠' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '我的发布' })).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: '我卖出的' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('banner')).toHaveLength(1)
  })

  it('刷新当前工作台时不丢失业务标签和角色', async () => {
    renderWorkbench()
    await screen.findByText('课程相机')
    fireEvent.click(screen.getByRole('button', { name: '刷新' }))

    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(([url]) => {
        const parsed = new URL(String(url))
        return parsed.pathname === '/api/trades/mine'
      })
      expect(calls.length).toBeGreaterThanOrEqual(2)
    })
    expect(screen.getByRole('tab', { name: '我卖出的' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '二手交易' })).toHaveAttribute('aria-selected', 'true')
  })

  it('切换业务标签后显示对应的双方角色入口', async () => {
    renderWorkbench()
    fireEvent.click(screen.getByRole('tab', { name: '免费借还' }))
    expect(screen.getByRole('tab', { name: '我借入的' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '我借出的' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: '免费转赠' }))
    expect(screen.getByRole('tab', { name: '我申请领取的' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '我赠出的' })).toBeInTheDocument()
  })

  it('旧交易链接重定向到新的流通工作台并保留角色', async () => {
    render(
      <MemoryRouter initialEntries={['/my-trades?role=seller']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: '我的流通' })).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: '我卖出的' })).toHaveAttribute('aria-selected', 'true')
  })

  it('交易记录默认展开首条待处理进度，其他记录保持紧凑', async () => {
    fetchMock.mockImplementation(async url => {
      const parsed = new URL(String(url))
      if (parsed.pathname.endsWith('/auth/me')) return json(currentUser)
      if (parsed.pathname === '/api/trades/mine') {
        return json(listing([
          sellerTrade(),
          { ...sellerTrade(), id: 8, buyer: { id: 4, nickname: '另一位买家' }, note: '周六交接' },
        ]))
      }
      return json({})
    })
    renderWorkbench()

    const first = await screen.findByRole('article', { name: '交易 7' })
    const second = screen.getByRole('article', { name: '交易 8' })
    expect(within(first).getByText('沟通 → 待发货 → 已发货 → 已收货')).toBeInTheDocument()
    expect(within(first).getByText('购买备注：周五下午在图书馆门口交接')).toBeInTheDocument()
    expect(within(second).queryByText('购买备注：周六交接')).not.toBeInTheDocument()
  })
})

describe('二手交易状态与操作', () => {
  it('卖家接受或拒绝申请，拒绝前需要确认', async () => {
    let rows = [sellerTrade(), { ...sellerTrade(), id: 8, buyer: { id: 4, nickname: '第二位买家' } }]
    fetchMock.mockImplementation(async url => {
      const parsed = new URL(String(url))
      if (parsed.pathname.endsWith('/auth/me')) return json(currentUser)
      if (parsed.pathname === '/api/trades/mine') {
        return json(listing(parsed.searchParams.get('role') === 'seller' ? rows : []))
      }
      const match = parsed.pathname.match(/\/trades\/(\d+)\/(accept|reject)/)
      if (match) {
        const id = Number(match[1])
        const status = match[2] === 'accept' ? 'reserved' : 'rejected'
        rows = rows.map(row => row.id === id ? { ...row, status } : row)
        return json(rows.find(row => row.id === id))
      }
      return json({})
    })
    renderWorkbench()

    const first = await screen.findByRole('article', { name: '交易 7' })
    const second = screen.getByRole('article', { name: '交易 8' })
    fireEvent.click(within(first).getByRole('button', { name: '接受申请' }))
    await waitFor(() => expect(within(screen.getByRole('article', { name: '交易 7' })).getByText('待支付')).toBeInTheDocument())

    fireEvent.click(within(second).getByRole('button', { name: '拒绝申请' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('拒绝这次购买申请？')
    fireEvent.click(screen.getByRole('button', { name: '确认拒绝' }))
    await waitFor(() => expect(within(screen.getByRole('article', { name: '交易 8' })).getByText('已拒绝')).toBeInTheDocument())
  })

  it('待发货时只有卖家可发货，已发货时买家可确认收货', async () => {
    let trade: Trade = { ...pendingTrade, status: 'paid', paid_at: timestamp }
    fetchMock.mockImplementation(async url => {
      const parsed = new URL(String(url))
      if (parsed.pathname.endsWith('/auth/me')) return json(currentUser)
      if (parsed.pathname === '/api/trades/mine') return json(listing([trade]))
      if (parsed.pathname.endsWith('/ship')) trade = { ...trade, status: 'shipped', shipped_at: timestamp }
      if (parsed.pathname.endsWith('/receive')) trade = { ...trade, status: 'completed', received_at: timestamp, completed_at: timestamp }
      return json(trade)
    })
    const { unmount } = renderWorkbench('/activity?tab=trades&role=seller')
    fireEvent.click(await screen.findByRole('button', { name: '发货' }))
    fireEvent.click(await screen.findByRole('button', { name: '确认发货' }))
    expect(await screen.findByText('已确认发货。')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '收货' })).not.toBeInTheDocument()
    unmount()
    renderWorkbench('/activity?tab=trades&role=buyer')
    fireEvent.click(await screen.findByRole('button', { name: '收货' }))
    fireEvent.click(await screen.findByRole('button', { name: '确认收货' }))
    expect(await screen.findByText('已确认收货。')).toBeInTheDocument()
    expect(screen.getByText(/成交时间：/)).toBeInTheDocument()
  })
})
