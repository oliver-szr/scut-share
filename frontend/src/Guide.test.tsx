import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import AppRoutes from './AppRoutes'

const fetchMock = vi.fn<typeof fetch>()
const timestamp = '2026-12-10T08:00:00Z'
const newUser = {
  id: 9,
  nickname: '新同学',
  campus: '五山校区',
  student_no_masked: '***0009',
  created_at: timestamp,
  guide_completed: false,
}
const emptyItems = { items: [], total: 0, page: 1, page_size: 12 }
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async (url, init) => {
    const path = String(url)
    if (path.endsWith('/auth/me')) return json(newUser)
    if (path.endsWith('/guide/complete')) {
      expect(init?.method).toBe('POST')
      return json({ completed: true })
    }
    if (path.includes('/items')) return json(emptyItems)
    if (path.endsWith('/conversations/unread-count')) return json({ count: 0 })
    return json({})
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('新用户指引', () => {
  it('登录后自动出现，并能按步骤完成', async () => {
    renderApp()

    expect(await screen.findByRole('dialog', { name: '新手指引' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '认识华园易享' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '下一步' }))
    expect(await screen.findByRole('heading', { name: '找到需要的物品' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '跳过指引' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/guide/complete'))).toBe(true))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新手指引' })).not.toBeInTheDocument())
  })

  it('在最后一步固定小满，结束后恢复自由活动', async () => {
    const { container } = renderApp()
    await screen.findByRole('dialog', { name: '新手指引' })
    for (const title of ['找到需要的物品', '发布你的物品', '查看我的流通', '及时查看消息', '随时问问小满']) {
      fireEvent.click(screen.getByRole('button', { name: '下一步' }))
      await screen.findByRole('heading', { name: title }, { timeout: 2000 })
    }

    expect(container.querySelector('.xiaoman-dock')).toHaveClass('xiaoman-guide-pinned')
    fireEvent.click(screen.getByRole('button', { name: '开始使用' }))
    await waitFor(() => expect(container.querySelector('.xiaoman-dock')).not.toHaveClass('xiaoman-guide-pinned'))
  })
})
