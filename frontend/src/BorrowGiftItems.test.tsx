import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Item } from './api/items'
import type { Borrow } from './api/borrows'
import type { Gift } from './api/gifts'
import { MyBorrowsPage } from './pages/MyBorrowsPage'
import { MyGiftsPage } from './pages/MyGiftsPage'
import { MyItemsPage } from './pages/MyItemsPage'

const timestamp = '2026-12-09T08:00:00Z'
const yesterday = '2026-12-08T08:00:00Z'
const tomorrow = '2026-12-10T08:00:00Z'
const item: Item = {
  id: 3,
  owner_id: 1,
  title: '便携投影仪',
  description: '班级活动可借用',
  mode: 'borrow',
  category: '数码配件',
  campus: '五山校区',
  price_cents: null,
  borrow_note: '请提前沟通借还时间',
  status: 'published',
  availability: 'reserved',
  interest_tags: ['数码', '学习'],
  images: [{ id: 1, url: '/api/items/images/projector.jpg', content_type: 'image/jpeg' }],
  owner: { id: 1, nickname: '物主同学' },
  created_at: timestamp,
  updated_at: timestamp,
}
const borrow: Borrow = {
  id: 11,
  item_id: 3,
  owner_id: 1,
  borrower_id: 2,
  requested_start_at: yesterday,
  expected_return_at: tomorrow,
  note: '周四晚上使用',
  status: 'pending',
  owner_handover_confirmed_at: null,
  borrower_handover_confirmed_at: null,
  owner_return_confirmed_at: null,
  borrower_return_confirmed_at: null,
  created_at: timestamp,
  updated_at: timestamp,
  borrowed_at: null,
  completed_at: null,
  item: { id: 3, title: item.title, images: item.images },
  owner: { id: 1, nickname: '物主同学' },
  borrower: { id: 2, nickname: '借用人同学' },
}
const gift: Gift = {
  id: 15,
  item_id: 4,
  owner_id: 2,
  recipient_id: 1,
  note: '教学楼一楼交接',
  status: 'pending',
  owner_confirmed_at: null,
  recipient_confirmed_at: null,
  completed_at: null,
  created_at: timestamp,
  updated_at: timestamp,
  item: {
    id: 4,
    title: '闲置教材礼包',
    images: [{ id: 2, url: '/api/items/images/books.jpg', content_type: 'image/jpeg' }],
  },
  owner: { id: 2, nickname: '赠予同学' },
  recipient: { id: 1, nickname: '领取同学' },
}

const fetchMock = vi.fn<typeof fetch>()
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

function renderBorrow(path = '/activity?tab=borrows&role=borrower') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MyBorrowsPage embedded />
    </MemoryRouter>,
  )
}

function renderGift(path = '/activity?tab=gifts&role=recipient') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MyGiftsPage embedded />
    </MemoryRouter>,
  )
}

function renderItems() {
  return render(
    <MemoryRouter initialEntries={['/activity?tab=items']}>
      <MyItemsPage embedded />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('免费借还生命周期', () => {
  it('借用人取消待处理申请前显示确认，成功后展示终止状态', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/borrows/mine') {
        return json({ borrows: [borrow], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/cancel') && init?.method === 'POST') {
        return json({ ...borrow, status: 'canceled' })
      }
      return json({})
    })
    renderBorrow()

    const row = await screen.findByRole('article', { name: '借还 11' })
    fireEvent.click(within(row).getByRole('button', { name: '取消申请' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('取消这次借用申请？')
    fireEvent.click(screen.getByRole('button', { name: '确认取消' }))
    expect((await screen.findAllByText('已取消')).length).toBeGreaterThan(0)
  })

  it('双方交接确认后进入借用中，单方交接只显示等待', async () => {
    let current: Borrow = { ...borrow, status: 'approved' }
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/borrows/mine') {
        return json({ borrows: [current], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/confirm-handover') && init?.method === 'POST') {
        current = { ...current, borrower_handover_confirmed_at: timestamp }
        return json(current)
      }
      return json({})
    })
    renderBorrow()

    fireEvent.click(await screen.findByRole('button', { name: '确认已收到物品' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('确认收到物品？')
    fireEvent.click(screen.getByRole('button', { name: '确认交接' }))
    expect(await screen.findByText('等待物主确认交接')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '取消待交接' })).not.toBeInTheDocument()
  })

  it('借用中显示逾期和时间进度，归还确认后进入等待状态', async () => {
    let current: Borrow = {
      ...borrow,
      status: 'borrowed',
      owner_handover_confirmed_at: timestamp,
      borrower_handover_confirmed_at: timestamp,
      borrowed_at: '2026-12-06T08:00:00Z',
      expected_return_at: yesterday,
    }
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/borrows/mine') {
        return json({ borrows: [current], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/confirm-return') && init?.method === 'POST') {
        current = {
          ...current,
          status: 'return_pending',
          borrower_return_confirmed_at: timestamp,
        }
        return json(current)
      }
      return json({})
    })
    renderBorrow()

    expect(await screen.findByText('已逾期')).toBeInTheDocument()
    expect(screen.getByText('借用时间进度')).toBeInTheDocument()
    expect(screen.getByText('请尽快联系对方确认归还时间。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '确认已归还物品' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('确认已归还物品？')
    fireEvent.click(screen.getByRole('button', { name: '确认归还' }))
    expect(await screen.findByText('等待物主确认归还')).toBeInTheDocument()
  })
})

describe('免费转赠', () => {
  it('物主同意领取前说明排他结果，并允许取消待交接', async () => {
    let current: Gift = gift
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/gifts/mine') {
        return json({ gifts: [current], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/approve') && init?.method === 'POST') {
        current = { ...current, status: 'approved' }
        return json(current)
      }
      return json({})
    })
    renderGift('/activity?tab=gifts&role=owner')

    fireEvent.click(await screen.findByRole('button', { name: '同意领取' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('其他待处理申请将自动拒绝')
    fireEvent.click(screen.getByRole('button', { name: '确认同意' }))
    expect(await screen.findByText('已同意，待交接')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '取消待交接' })).toBeInTheDocument()
  })

  it('同意一个领取申请后重新拉取列表，展示其他申请的拒绝结果', async () => {
    const competing = { ...gift, id: 16, recipient: { id: 3, nickname: '另一位同学' } }
    let rows: Gift[] = [gift, competing]
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/gifts/mine') {
        return json({ gifts: rows, total: rows.length, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/approve') && init?.method === 'POST') {
        rows = [
          { ...gift, status: 'approved' },
          { ...competing, status: 'rejected' },
        ]
        return json(rows[0])
      }
      return json({})
    })
    renderGift('/activity?tab=gifts&role=owner')

    const card = await screen.findByRole('article', { name: '转赠 15' })
    fireEvent.click(within(card).getByRole('button', { name: '同意领取' }))
    fireEvent.click(await screen.findByRole('button', { name: '确认同意' }))
    expect(await screen.findByText('已同意，待交接')).toBeInTheDocument()
    const competingCard = screen.getByRole('article', { name: '转赠 16' })
    expect(within(competingCard).getByText('已拒绝')).toBeInTheDocument()
  })

  it('双方分别确认交付和领取，完成后不显示专用聊天', async () => {
    let current: Gift = { ...gift, status: 'approved' }
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/gifts/mine') {
        return json({ gifts: [current], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname.endsWith('/confirm') && init?.method === 'POST') {
        current = {
          ...current,
          status: 'completed',
          owner_confirmed_at: timestamp,
          recipient_confirmed_at: timestamp,
          completed_at: timestamp,
        }
        return json(current)
      }
      return json({})
    })
    renderGift()

    expect(screen.queryByRole('button', { name: '联系对方' })).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: '确认已领取物品' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('确认已领取物品？')
    fireEvent.click(screen.getByRole('button', { name: '确认领取' }))
    expect(await screen.findByText('转赠完成')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '查看进度' }))
    expect(screen.getByText(/完成时间：/)).toBeInTheDocument()
  })
})

describe('我的发布', () => {
  it('展示发布状态，已下架物品仍可进入编辑', async () => {
    const withdrawn = { ...item, id: 4, status: 'withdrawn' as const, availability: 'unavailable' as const }
    fetchMock.mockImplementation(async url => {
      if (new URL(String(url)).pathname === '/api/items/mine') {
        return json({ items: [item, withdrawn], total: 2, page: 1, page_size: 20 })
      }
      return json({})
    })
    renderItems()

    expect(await screen.findByText('已发布')).toBeInTheDocument()
    expect(screen.getAllByText('已下架').length).toBeGreaterThan(0)
    const withdrawnCard = screen.getByRole('article', { name: `我的发布 ${withdrawn.id}` })
    fireEvent.click(within(withdrawnCard).getByRole('button', { name: '编辑' }))
    expect(await screen.findByRole('form', { name: '编辑物品' })).toBeInTheDocument()
  })

  it('已发布物品可确认下架并保留在列表中', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const parsed = new URL(String(url))
      if (parsed.pathname === '/api/items/mine') {
        return json({ items: [item], total: 1, page: 1, page_size: 20 })
      }
      if (parsed.pathname === `/api/items/${item.id}` && init?.method === 'DELETE') {
        return json({ ...item, status: 'withdrawn', availability: 'unavailable' })
      }
      return json({})
    })
    renderItems()

    const card = await screen.findByRole('article', { name: `我的发布 ${item.id}` })
    fireEvent.click(within(card).getByRole('button', { name: '更多操作' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: '下架' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('下架这件物品？')
    fireEvent.click(screen.getByRole('button', { name: '确认下架' }))
    expect(await screen.findByText('已下架')).toBeInTheDocument()
  })
})
