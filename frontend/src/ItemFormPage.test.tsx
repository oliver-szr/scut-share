import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemForm } from './components/ItemForm'
import { itemsApi, type Item } from './api/items'
import { ApiError } from './api/client'

const existingItem: Item = {
  id: 7,
  owner_id: 1,
  title: '旧书',
  description: '有少量笔记',
  category: '教材资料',
  mode: 'sale',
  campus: '五山校区',
  price_cents: 2500,
  borrow_note: null,
  status: 'published',
  availability: 'available',
  interest_tags: ['阅读'],
  images: [],
  owner: { id: 1, nickname: '演示物主' },
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
}

function renderForm(initial?: Item, onCancel = vi.fn()) {
  return {
    onCancel,
    ...render(
      <MemoryRouter>
        <ItemForm initial={initial} onSuccess={vi.fn()} onCancel={onCancel} />
      </MemoryRouter>,
    ),
  }
}

beforeEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:preview'),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  })
})

describe('发布与编辑物品工作台', () => {
  it('用单选卡片切换三种流通方式，并只显示对应业务字段', () => {
    renderForm()

    expect(screen.getByRole('radiogroup', { name: '物品流通方式' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /二手出售/ })).toBeChecked()
    expect(screen.getByLabelText('售价（元）')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /免费借还/ }))
    expect(screen.getByLabelText('借用说明')).toBeInTheDocument()
    expect(screen.queryByLabelText('售价（元）')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /免费转赠/ }))
    expect(screen.queryByLabelText('售价（元）')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('借用说明')).not.toBeInTheDocument()
  })

  it('输入内容会实时更新右侧物品卡预览', () => {
    renderForm()
    const preview = screen.getByRole('complementary', { name: '实时预览' })

    fireEvent.change(screen.getByLabelText('物品名称'), { target: { value: '课程相机' } })
    fireEvent.change(screen.getByLabelText('物品描述'), { target: { value: '适合课程拍摄' } })
    fireEvent.change(screen.getByLabelText('售价（元）'), { target: { value: '120' } })

    expect(within(preview).getByText('课程相机')).toBeInTheDocument()
    expect(within(preview).getByText((_, node) => node?.textContent === '¥120')).toBeInTheDocument()
    expect(within(preview).getByText('五山校区')).toBeInTheDocument()
  })

  it('可以预览并移除最多三张图片，超过三张时阻止继续', () => {
    renderForm()
    const input = screen.getByLabelText('物品图片', { selector: 'input' })
    const images = Array.from(
      { length: 3 },
      (_, index) => new File(['image'], `${index}.png`, { type: 'image/png' }),
    )

    fireEvent.change(input, { target: { files: images } })
    expect(screen.getAllByAltText(/图片预览/)).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: '移除第 2 张图片' }))
    expect(screen.getAllByAltText(/图片预览/)).toHaveLength(2)

    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: 4 },
          (_, index) => new File(['image'], `${index}.png`, { type: 'image/png' }),
        ),
      },
    })
    expect(screen.getByRole('alert')).toHaveTextContent('最多选择 3 张图片')
  })

  it('阻止非法售价和超过 5 MB 的图片提交', async () => {
    const create = vi.spyOn(itemsApi, 'create')
    renderForm()
    fireEvent.change(screen.getByLabelText('物品名称'), { target: { value: '课程相机' } })
    fireEvent.change(screen.getByLabelText('物品描述'), { target: { value: '适合课程拍摄' } })
    fireEvent.change(screen.getByLabelText('售价（元）'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: /发布物品/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('大于 0 的售价')
    expect(create).not.toHaveBeenCalled()

    const oversized = new File(['x'], 'large.png', { type: 'image/png' })
    Object.defineProperty(oversized, 'size', { value: 5 * 1024 * 1024 + 1 })
    fireEvent.change(screen.getByLabelText('售价（元）'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('物品图片', { selector: 'input' }), { target: { files: [oversized] } })
    fireEvent.click(screen.getByRole('button', { name: /发布物品/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('不能超过 5 MB')
  })

  it('提交失败时保留输入内容并显示错误', async () => {
    vi.spyOn(itemsApi, 'create').mockRejectedValueOnce(new ApiError(503, '服务暂时不可用'))
    renderForm()
    fireEvent.change(screen.getByLabelText('物品名称'), { target: { value: '课程相机' } })
    fireEvent.change(screen.getByLabelText('物品描述'), { target: { value: '适合课程拍摄' } })
    fireEvent.change(screen.getByLabelText('售价（元）'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: /发布物品/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用')
    expect(screen.getByLabelText('物品名称')).toHaveValue('课程相机')
  })

  it('已有进行中的业务时锁定流通方式和售价，但仍可修改描述', () => {
    renderForm({ ...existingItem, availability: 'reserved' })

    expect(screen.getByRole('radio', { name: /免费借还/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByLabelText('售价（元）')).toBeDisabled()
    expect(screen.getByLabelText('物品描述')).toBeEnabled()
  })

  it('取消编辑时先确认，并允许继续编辑', async () => {
    const { onCancel } = renderForm(existingItem)
    fireEvent.change(screen.getByLabelText('物品名称'), { target: { value: '旧书（有笔记）' } })
    fireEvent.click(screen.getByRole('button', { name: '取消' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('放弃未保存的修改')
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }))
    await waitFor(() => expect(screen.getByRole('alertdialog', { hidden: true })).toHaveAttribute('data-closed'))
    expect(onCancel).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    fireEvent.click(await screen.findByRole('button', { name: '放弃修改' }))
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1))
  })
})
