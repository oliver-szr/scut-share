import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clampPosition, nextRoamTarget, reactXiaoman, slimeHopPosition, XiaomanPet } from './XiaomanPet'
import { XIAOMAN_GUIDE_PIN_EVENT } from './xiaoman-events'
import { AuthProvider } from '../auth/AuthContext'

beforeEach(() => {
  window.localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function openInteractions() {
  fireEvent.click(screen.getByRole('button', { name: /小满，单击打开/ }))
  fireEvent.click(screen.getByRole('button', { name: '互动' }))
}

it('shows only settings, interaction and chat in the main menu', () => {
  render(<MemoryRouter initialEntries={['/items']}><XiaomanPet /></MemoryRouter>)
  const figure = screen.getByRole('button', { name: /小满，单击打开/ })
  fireEvent.click(figure)
  expect(screen.getByRole('button', { name: '设置' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '互动' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '聊天' })).toBeInTheDocument()
  expect(screen.queryAllByRole('link')).toHaveLength(0)
  expect(screen.queryByRole('button', { name: '连跳一下' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '原地睡一会儿' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '互动' }))
  expect(screen.getByText('执行所选动作后，小满会继续自由活动。')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '连跳一下' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '原地睡一会儿' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '‹ 返回菜单' }))
  fireEvent.click(screen.getByRole('button', { name: '设置' }))
  expect(screen.getByRole('button', { name: '停在原地' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '停在原地' }))
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()
})

it('closes the side menu from outside, Escape, or a second click', () => {
  render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const figure = screen.getByRole('button', { name: /小满，单击打开/ })

  fireEvent.click(figure)
  expect(screen.getByLabelText('小满快捷菜单')).toBeInTheDocument()
  fireEvent.pointerDown(document.body)
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()

  fireEvent.click(figure)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()

  fireEvent.click(figure)
  fireEvent.click(figure)
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()
})

it('opens chat on double click without leaving the side menu open', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: '未登录' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  })))
  render(<MemoryRouter><AuthProvider><XiaomanPet /></AuthProvider></MemoryRouter>)
  const figure = screen.getByRole('button', { name: /小满，单击打开/ })

  fireEvent.click(figure, { detail: 1 })
  expect(screen.getByLabelText('小满快捷菜单')).toBeInTheDocument()
  fireEvent.click(figure, { detail: 2 })
  fireEvent.doubleClick(figure)

  expect(await screen.findByRole('dialog', { name: '小满对话' }, { timeout: 5000 })).toBeInTheDocument()
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()
})

it('pins and pauses Xiaoman during the guide, then restores the previous hidden state', () => {
  window.localStorage.setItem('scut-share-xiaoman-hidden', '1')
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  expect(screen.getByRole('button', { name: '唤出小满' })).toBeInTheDocument()

  act(() => {
    window.dispatchEvent(new CustomEvent(XIAOMAN_GUIDE_PIN_EVENT, { detail: { active: true } }))
  })
  expect(screen.queryByRole('button', { name: '唤出小满' })).not.toBeInTheDocument()
  expect(container.querySelector('.xiaoman-dock')).toHaveClass('xiaoman-guide-pinned')
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-still')

  act(() => {
    window.dispatchEvent(new CustomEvent(XIAOMAN_GUIDE_PIN_EVENT, { detail: { active: false } }))
  })
  expect(screen.getByRole('button', { name: '唤出小满' })).toBeInTheDocument()
})

it('renders the black ball with separate eyes and reacts to completed work', () => {
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  expect(container.querySelector('.xiaoman-body')).toHaveAttribute('src', '/xiaoman/black-ball-body.png')
  expect(container.querySelectorAll('.xiaoman-pupil')).toHaveLength(2)
  act(() => reactXiaoman({ pose: 'gift', message: '转赠完成' }))
  expect(screen.getByText('转赠完成')).toBeInTheDocument()
  expect(container.querySelector('.xiaoman-pose-gift .xiaoman-gift')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /小满，单击打开/ }))
  fireEvent.click(screen.getByRole('button', { name: '设置' }))
  fireEvent.click(screen.getByRole('button', { name: '暂时收起小满' }))
  expect(window.localStorage.getItem('scut-share-xiaoman-hidden')).toBe('1')
  fireEvent.click(screen.getByRole('button', { name: '唤出小满' }))
  expect(container.querySelector('.xiaoman-body')).toBeInTheDocument()
})

it('travels forward and up, then forward and down to the same height', () => {
  const from = { x: 0, y: -150 }
  const to = { x: -40, y: -150 }
  expect(slimeHopPosition(from, to, 42, 0)).toEqual(from)
  expect(slimeHopPosition(from, to, 42, .25)).toEqual({ x: -10, y: -181.5 })
  expect(slimeHopPosition(from, to, 42, .5)).toEqual({ x: -20, y: -192 })
  expect(slimeHopPosition(from, to, 42, .75)).toEqual({ x: -30, y: -181.5 })
  expect(slimeHopPosition(from, to, 42, 1)).toEqual(to)
})

it('moves along the arc each frame and pauses on landing', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const dock = () => container.querySelector('.xiaoman-dock')
  const x = () => Number(dock()?.getAttribute('style')?.match(/--xiaoman-x: (-?[\d.]+)px/)?.[1])
  const y = () => Number(dock()?.getAttribute('style')?.match(/--xiaoman-y: (-?[\d.]+)px/)?.[1])
  act(() => vi.advanceTimersByTime(550))
  expect(dock()).toHaveClass('xiaoman-walking', 'xiaoman-hopping')
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-hop')
  expect(x()).toBe(0)
  act(() => vi.advanceTimersByTime(75))
  const takeoffX = x()
  expect(takeoffX).toBeLessThan(0)
  expect(takeoffX).toBeGreaterThan(-46)
  expect(y()).toBeLessThan(0)
  expect(dock()).toHaveStyle('--xiaoman-move-ms: 0ms')
  act(() => vi.advanceTimersByTime(250))
  expect(x()).toBeLessThan(takeoffX)
  expect(y()).toBeLessThan(-35)
  act(() => vi.advanceTimersByTime(350))
  expect(dock()).toHaveClass('xiaoman-walking')
  expect(dock()).not.toHaveClass('xiaoman-hopping')
  const landedX = x()
  expect(landedX).toBeLessThan(takeoffX)
  expect(Math.abs(landedX)).toBeLessThanOrEqual(46)
  expect(y()).toBe(0)
  const landingFx = container.querySelector('.xiaoman-land-fx')
  expect(landingFx).toBeInTheDocument()
  expect(landingFx?.querySelectorAll('.xiaoman-land-ring')).toHaveLength(2)
  expect(landingFx?.querySelectorAll('.xiaoman-land-puff')).toHaveLength(2)
  const landingPosition = landingFx?.getAttribute('style')
  act(() => vi.advanceTimersByTime(150))
  expect(dock()).toHaveClass('xiaoman-hopping')
  expect(x()).toBeLessThan(landedX)
  expect(y()).toBeLessThan(0)
  expect(container.querySelector('.xiaoman-land-fx')?.getAttribute('style')).toBe(landingPosition)
  act(() => vi.advanceTimersByTime(300))
  expect(container.querySelector('.xiaoman-land-fx')).not.toBeInTheDocument()
})

it('keeps looking toward a stationary cursor while hopping', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const figure = container.querySelector('.xiaoman-figure') as HTMLButtonElement
  let left = 100
  vi.spyOn(figure, 'getBoundingClientRect').mockImplementation(() => ({
    left, top: 100, width: 110, height: 144, right: left + 110, bottom: 244,
    x: left, y: 100, toJSON: () => ({}),
  }))
  fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 250, clientY: 150 })
  act(() => vi.advanceTimersByTime(20))
  expect(container.querySelector('.xiaoman-character')).toHaveStyle('--xiaoman-gaze-x: 3.1666666666666665px')
  act(() => vi.advanceTimersByTime(530))
  expect(container.querySelector('.xiaoman-dock')).toHaveClass('xiaoman-hopping')
  left = 300
  act(() => vi.advanceTimersByTime(20))
  expect(container.querySelector('.xiaoman-character')).toHaveStyle('--xiaoman-gaze-x: -3.5px')
})

it('uses actual vertical coordinates for repeated and happy jumps', () => {
  vi.useFakeTimers()
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const x = () => Number(container.querySelector('.xiaoman-dock')?.getAttribute('style')?.match(/--xiaoman-x: (-?[\d.]+)px/)?.[1])
  const y = () => Number(container.querySelector('.xiaoman-dock')?.getAttribute('style')?.match(/--xiaoman-y: (-?[\d.]+)px/)?.[1])
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '连跳一下' }))
  act(() => vi.advanceTimersByTime(280))
  expect(y()).toBeLessThan(-60)
  expect(x()).toBe(0)
  act(() => vi.advanceTimersByTime(560))
  expect(y()).toBeLessThan(-60)
  expect(container.querySelector('.xiaoman-land-fx')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(900))
  expect(y()).toBe(0)
  expect(container.querySelector('.xiaoman-land-fx')).toBeInTheDocument()
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '开心弹高' }))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-cheer')
  act(() => vi.advanceTimersByTime(380))
  expect(y()).toBeLessThan(-40)
  expect(x()).toBe(0)
  act(() => vi.advanceTimersByTime(1180))
  expect(y()).toBe(0)
  expect(container.querySelector('.xiaoman-land-fx')).toBeInTheDocument()
})

it('plays the full jump even if the system requests reduced motion', () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }))
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const y = () => Number(container.querySelector('.xiaoman-dock')?.getAttribute('style')?.match(/--xiaoman-y: (-?[\d.]+)px/)?.[1])
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '连跳一下' }))
  expect(container.querySelector('.xiaoman-character')).not.toHaveClass('xiaoman-still')
  act(() => vi.advanceTimersByTime(280))
  expect(y()).toBeLessThan(-60)
  act(() => vi.advanceTimersByTime(280))
  expect(container.querySelector('.xiaoman-land-fx')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(1180))
  expect(y()).toBe(0)
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '开心弹高' }))
  act(() => vi.advanceTimersByTime(380))
  expect(y()).toBeLessThan(-80)
})

it('chooses nearby targets across the full viewport, including after a drag', () => {
  vi.stubGlobal('innerWidth', 1200)
  vi.stubGlobal('innerHeight', 800)
  const farLeft = clampPosition({ x: -9999, y: -9999 }, false)
  expect(farLeft.x).toBeLessThan(-1000)
  const target = nextRoamTarget(farLeft, false, () => .125)
  expect(target.x).toBeGreaterThan(farLeft.x)
  expect(Math.hypot(target.x - farLeft.x, target.y - farLeft.y)).toBeLessThan(300)
  const afterDrag = nextRoamTarget({ x: -800, y: -200 }, false, () => .5)
  expect(Math.hypot(afterDrag.x + 800, afterDrag.y + 200)).toBeLessThan(300)
  expect(clampPosition({ x: 0, y: 9999 }, true).y).toBe(0)
})

it('offers expressions, props, sleep, and a return to roaming', () => {
  vi.useFakeTimers()
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '抬眼思考' }))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-think')
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '原地睡一会儿' }))
  expect(container.querySelector('.xiaoman-chair')).not.toBeInTheDocument()
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-sleepReady')
  act(() => vi.advanceTimersByTime(500))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-sleep')
  expect(container.querySelector('.xiaoman-zzz')).toHaveTextContent('Zzz')
  openInteractions()
  fireEvent.click(screen.getByRole('button', { name: '继续跳跃' }))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-wake')
  act(() => vi.advanceTimersByTime(350))
  expect(Number(container.querySelector('.xiaoman-dock')?.getAttribute('style')?.match(/--xiaoman-y: (-?[\d.]+)px/)?.[1])).toBeLessThan(0)
  act(() => vi.advanceTimersByTime(370))
  expect(container.querySelector('.xiaoman-land-fx')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(280))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-idle')
  act(() => vi.advanceTimersByTime(550))
  expect(container.querySelector('.xiaoman-dock')).toHaveClass('xiaoman-walking')
})

it('speaks spontaneously, rests after roaming, then resumes hopping', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  act(() => vi.advanceTimersByTime(4300))
  expect(screen.getByText('今天也来看看有什么新发现吧！')).toBeInTheDocument()
  let sawSleep = false
  let hoppedAfterSleep = false
  for (let i = 0; i < 85; i++) {
    act(() => vi.advanceTimersByTime(500))
    if (container.querySelector('.xiaoman-zzz')) sawSleep = true
    if (sawSleep && container.querySelector('.xiaoman-dock')?.classList.contains('xiaoman-walking')) hoppedAfterSleep = true
  }
  expect(sawSleep).toBe(true)
  expect(hoppedAfterSleep).toBe(true)
})

it('cries while dragged, avoids opening the menu, and resumes at a bounded speed', () => {
  vi.useFakeTimers()
  const { container } = render(<MemoryRouter><XiaomanPet /></MemoryRouter>)
  const figure = screen.getByRole('button', { name: /小满，单击打开/ })
  fireEvent.pointerDown(figure, { pointerId: 1, button: 0, clientX: 900, clientY: 600 })
  act(() => vi.advanceTimersByTime(260))
  expect(container.querySelector('.xiaoman-tear-left')).toBeInTheDocument()
  expect(container.querySelectorAll('.xiaoman-struggle')).toHaveLength(2)
  act(() => vi.advanceTimersByTime(260))
  expect(container.querySelector('.xiaoman-character')).toHaveClass('xiaoman-pose-lift2')
  fireEvent.pointerMove(figure, { pointerId: 1, clientX: 200, clientY: 450 })
  expect(container.querySelector('.xiaoman-dock')).toHaveStyle('--xiaoman-x: -700px; --xiaoman-y: -150px')
  fireEvent.pointerUp(figure, { pointerId: 1 })
  fireEvent.click(figure)
  expect(screen.queryByLabelText('小满快捷菜单')).not.toBeInTheDocument()
  expect(screen.getByText('呜呜，轻一点嘛！')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(550))
  const duration = Number(container.querySelector('.xiaoman-dock')?.getAttribute('style')?.match(/--xiaoman-move-ms: (\d+)ms/)?.[1])
  expect(duration).toBe(0)
})

