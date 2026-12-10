import { readFileSync } from 'node:fs'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { TooltipProvider } from './components/ui/tooltip'
import App from './App'

const styles = readFileSync('src/styles.css', 'utf8')

const fetchMock = vi.fn<typeof fetch>()
const emptyList = { items: [], total: 0, page: 1, page_size: 12 }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
function renderHome() { return render(<MemoryRouter><AuthProvider><TooltipProvider><App /></TooltipProvider></AuthProvider></MemoryRouter>) }
beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockImplementation(async url => String(url).endsWith('/auth/me') ? json({ detail: '未登录' }, 401) : json(emptyList)) })
afterEach(() => { vi.unstubAllGlobals(); fetchMock.mockReset() })

describe('发现页', () => {
  it('全局链接颜色重置不会覆盖按钮主题文字', () => {
    expect(styles).toContain('a:not([data-slot="button"])')
  })

  it('展示三种流通方式并读取真实物品接口', async () => {
    renderHome()
    expect(screen.getByRole('heading', { level: 1, name: '校园集市' })).toBeInTheDocument()
    expect(screen.getByText('二手出售')).toBeInTheDocument()
    expect(screen.getByText('免费借还')).toBeInTheDocument()
    expect(screen.getByText('免费转赠')).toBeInTheDocument()
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/items'))).toBe(true))
  })
  it('切换流通方式会更新接口筛选', async () => {
    renderHome()
    fireEvent.click(screen.getByRole('link', { name: '逛二手' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('mode=sale'))).toBe(true))
  })
  it('接口错误时提供重试', async () => {
    let calls = 0
    fetchMock.mockImplementation(async url => {
      if (String(url).endsWith('/auth/me')) return json({ detail: '未登录' }, 401)
      calls += 1
      return calls === 1 ? json({ detail: '暂时失败' }, 503) : json(emptyList)
    })
    renderHome()
    expect(await screen.findByText('暂时失败')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(calls).toBe(2))
  })
})
