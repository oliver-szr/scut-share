import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLocation } from 'react-router-dom'
import { MessageCircle, Settings2, Sparkles } from 'lucide-react'
import { Button } from './ui/button'
import './xiaoman-pet.css'
import { XIAOMAN_GUIDE_PIN_EVENT } from './xiaoman-events'
import type { XiaomanGuidePinDetail } from './xiaoman-events'

const XiaomanChat = lazy(() => import('./XiaomanChat').then(module => ({ default: module.XiaomanChat })))

export type XiaomanPose = 'idle' | 'hop' | 'wave' | 'cheer' | 'offer' | 'run' | 'gift' | 'think' | 'lift' | 'lift2' | 'sleepReady' | 'sleep' | 'wake'
export type XiaomanReaction = { pose: XiaomanPose; message?: string }
type Position = { x: number; y: number }
type Activity = 'roam' | 'sleeping' | 'waking'
type DragStart = { id: number; x: number; y: number; position: Position }

const PET_EVENT = 'xiaoman:react'
const STORAGE_KEY = 'scut-share-xiaoman-hidden'
const SAYINGS = ['今天也来看看有什么新发现吧！', '借到好东西，记得按时归还哦。', '我在华园跳着逛逛～', '闲置的好物，也许正好有人需要。', '跳累了，等会儿睡一会。']

function limits(compact: boolean) {
  const width = compact ? 72 : 110
  const height = compact ? 96 : 144
  const right = compact ? 10 : 18
  const bottom = compact ? 78 : 10
  const baseLeft = window.innerWidth - right - width
  const baseTop = window.innerHeight - bottom - height
  return { minX: 4 - baseLeft, maxX: right - 4, minY: 4 - baseTop, maxY: compact ? 0 : bottom - 4, baseLeft, baseTop }
}

export function clampPosition(position: Position, compact: boolean): Position {
  const { minX, maxX, minY, maxY } = limits(compact)
  return { x: Math.max(minX, Math.min(maxX, position.x)), y: Math.max(minY, Math.min(maxY, position.y)) }
}

export function nextRoamTarget(current: Position, compact: boolean, random = Math.random): Position {
  let best = current
  let bestDistance = 0
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = random() * Math.PI * 2
    const stride = (compact ? 65 : 110) + random() * (compact ? 75 : 150)
    const candidate = clampPosition({ x: current.x + Math.cos(angle) * stride, y: current.y + Math.sin(angle) * stride * .68 }, compact)
    const distance = Math.hypot(candidate.x - current.x, candidate.y - current.y)
    if (distance > bestDistance) { best = candidate; bestDistance = distance }
    if (distance >= (compact ? 45 : 75)) break
  }
  if (bestDistance < 16) {
    const { minX, maxX, minY, maxY } = limits(compact)
    const stepX = compact ? 75 : 130
    const stepY = compact ? 55 : 90
    best = clampPosition({
      x: current.x + (current.x < (minX + maxX) / 2 ? stepX : -stepX),
      y: current.y + (current.y < (minY + maxY) / 2 ? stepY : -stepY),
    }, compact)
  }
  return best
}

export function slimeHopPosition(from: Position, to: Position, height: number, progress: number): Position {
  const t = Math.max(0, Math.min(1, progress))
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y - 4 * height * t * (1 - t),
  }
}

export function reactXiaoman(reaction: XiaomanReaction) {
  window.dispatchEvent(new CustomEvent<XiaomanReaction>(PET_EVENT, { detail: reaction }))
}

export function XiaomanPet() {
  const { pathname } = useLocation()
  const [hidden, setHidden] = useState(() => window.localStorage.getItem(STORAGE_KEY) === '1')
  const [paused, setPaused] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [interactionOpen, setInteractionOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMounted, setChatMounted] = useState(false)
  const [pose, setPose] = useState<XiaomanPose>('idle')
  const [message, setMessage] = useState('')
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 })
  const [moveMs, setMoveMs] = useState(0)
  const [walking, setWalking] = useState(false)
  const [hopActive, setHopActive] = useState(false)
  const [landingFx, setLandingFx] = useState<{ x: number; y: number; id: number } | null>(null)
  const [facingRight, setFacingRight] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [guidePinned, setGuidePinned] = useState(false)
  const [activity, setActivity] = useState<Activity>('roam')
  const [roamEpoch, setRoamEpoch] = useState(0)
  const [compact, setCompact] = useState(() => window.matchMedia?.('(max-width: 680px)').matches ?? false)
  const petRef = useRef<HTMLDivElement>(null)
  const figureRef = useRef<HTMLButtonElement>(null)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const poseRef = useRef<XiaomanPose>('idle')
  const messageRef = useRef('')
  const positionRef = useRef(position)
  const walkingSince = useRef(Date.now())
  const pendingPose = useRef<XiaomanPose | null>(null)
  const lastStopPose = useRef<XiaomanPose>('idle')
  const lastSaying = useRef(-1)
  const landingSeq = useRef(0)
  const resetTimer = useRef<number | undefined>(undefined)
  const longPressTimer = useRef<number | undefined>(undefined)
  const liftTimer = useRef<number | undefined>(undefined)
  const dragStart = useRef<DragStart | null>(null)
  const dragActive = useRef(false)
  const suppressClick = useRef(false)
  const guideWasHidden = useRef(false)
  const guideWasPaused = useRef(false)
  const guideWasActivity = useRef<Activity>('roam')

  useEffect(() => { poseRef.current = pose }, [pose])
  useEffect(() => { messageRef.current = message }, [message])
  useEffect(() => { positionRef.current = position }, [position])
  useEffect(() => () => { window.clearTimeout(longPressTimer.current); window.clearInterval(liftTimer.current); window.clearTimeout(resetTimer.current) }, [])

  useEffect(() => {
    if (!window.matchMedia) return
    const mobileQuery = window.matchMedia('(max-width: 680px)')
    const updateCompact = () => setCompact(mobileQuery.matches)
    mobileQuery.addEventListener('change', updateCompact)
    return () => { mobileQuery.removeEventListener('change', updateCompact) }
  }, [])

  const renderedPosition = () => {
    const rect = dockRef.current?.getBoundingClientRect()
    if (!rect?.width) return positionRef.current
    const { baseLeft, baseTop } = limits(compact)
    return clampPosition({ x: rect.left - baseLeft, y: rect.top - baseTop }, compact)
  }

  useEffect(() => {
    const onReaction = (event: Event) => {
      if (hidden || guidePinned) return
      const { pose: nextPose, message: nextMessage = '' } = (event as CustomEvent<XiaomanReaction>).detail
      window.clearTimeout(resetTimer.current)
      setRoamEpoch(value => value + 1)
      setMoveMs(0)
      setPosition(renderedPosition())
      setWalking(false)
      setPose(nextPose)
      setMessage(nextMessage)
      resetTimer.current = window.setTimeout(() => { setPose(activity === 'sleeping' ? 'sleep' : 'idle'); setMessage('') }, 3200)
    }
    window.addEventListener(PET_EVENT, onReaction)
    return () => window.removeEventListener(PET_EVENT, onReaction)
  }, [guidePinned, hidden, activity, compact])

  useEffect(() => {
    const onGuidePin = (event: Event) => {
      const { active } = (event as CustomEvent<XiaomanGuidePinDetail>).detail
      if (active) {
        guideWasHidden.current = hidden
        guideWasPaused.current = paused
        guideWasActivity.current = activity
        setGuidePinned(true)
        setHidden(false)
        setPaused(true)
        setMenuOpen(false)
        setInteractionOpen(false)
        setSettingsOpen(false)
        setDragging(false)
        setWalking(false)
        setHopActive(false)
        setLandingFx(null)
        setMessage('')
        setMoveMs(0)
        setPose('wave')
        window.clearTimeout(resetTimer.current)
        resetTimer.current = window.setTimeout(() => setPose('idle'), 2100)
      } else {
        setGuidePinned(false)
        setHidden(guideWasHidden.current)
        setPaused(guideWasPaused.current)
        setActivity(guideWasActivity.current)
        setWalking(false)
        setHopActive(false)
        setMoveMs(0)
        setPose(guideWasActivity.current === 'sleeping' ? 'sleep' : 'idle')
        walkingSince.current = Date.now()
      }
    }
    window.addEventListener(XIAOMAN_GUIDE_PIN_EVENT, onGuidePin)
    return () => window.removeEventListener(XIAOMAN_GUIDE_PIN_EVENT, onGuidePin)
  }, [activity, hidden, paused])

  useEffect(() => {
    if (!menuOpen) return
    const closeMenus = () => {
      setMenuOpen(false)
      setInteractionOpen(false)
      setSettingsOpen(false)
    }
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && dockRef.current?.contains(event.target)) return
      closeMenus()
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenus()
    }
    document.addEventListener('pointerdown', closeOutside, true)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  useEffect(() => {
    if (hidden || paused || menuOpen || chatOpen || dragging) return
    const timers: number[] = []
    let hopFrame = 0
    const later = (fn: () => void, delay: number) => { const id = window.setTimeout(fn, delay); timers.push(id) }
    if (activity === 'sleeping') {
      setWalking(false); setHopActive(false); setMoveMs(0); setPose('sleepReady')
      later(() => { setPose('sleep'); setMessage('呼……先睡一会儿。') }, 500)
      later(() => setMessage(''), 3300)
      later(() => setActivity('waking'), 10000)
      return () => timers.forEach(window.clearTimeout)
    }
    if (activity === 'waking') {
      setWalking(false); setHopActive(false); setMoveMs(0); setMessage('')
      setPose('wake')
      later(() => {
        const chosen = pendingPose.current
        pendingPose.current = null
        setPose(chosen ?? 'idle')
        setActivity('roam')
        walkingSince.current = Date.now()
        if (chosen) resetTimer.current = window.setTimeout(() => setPose('idle'), 2100)
      }, 1000)
      return () => timers.forEach(window.clearTimeout)
    }
    const schedule = (delay: number) => {
      later(() => {
        if (poseRef.current !== 'idle') { schedule(500); return }
        if (Date.now() - walkingSince.current > 17500) { setActivity('sleeping'); return }
        const current = positionRef.current
        const picked = nextRoamTarget(current, compact)
        const { minX, maxX } = limits(compact)
        const pickedX = clampPosition({ x: picked.x, y: current.y }, compact).x
        const fallbackX = current.x + (current.x < (minX + maxX) / 2 ? (compact ? 90 : 140) : -(compact ? 90 : 140))
        const target = clampPosition({ x: Math.abs(pickedX - current.x) >= 25 ? pickedX : fallbackX, y: current.y }, compact)
        const hopCount = Math.max(1, Math.ceil(Math.abs(target.x - current.x) / (compact ? 34 : 46)))
        setFacingRight(target.x > current.x)
        setWalking(true)
        setPose('hop')
        const hop = (index: number) => {
          if (index === hopCount) {
            setWalking(false)
            setHopActive(false)
            const options = (['think', 'wave', 'cheer'] as XiaomanPose[]).filter(value => value !== lastStopPose.current)
            const stopPose = options[Math.floor(Math.random() * options.length)]
            lastStopPose.current = stopPose
            setPose(stopPose)
            later(() => { setPose('idle'); schedule(450 + Math.random() * 750) }, 650 + Math.random() * 600)
            return
          }
          const from = { x: current.x + (target.x - current.x) * index / hopCount, y: current.y }
          const to = { x: current.x + (target.x - current.x) * (index + 1) / hopCount, y: current.y }
          const top = limits(compact).baseTop + from.y
          const height = Math.min(compact ? 54 : 82, Math.max(0, top - 8))
          const start = performance.now()
          setHopActive(true)
          const animate = (now: number) => {
            const t = Math.min(1, (now - start) / 660)
            const point = slimeHopPosition(from, to, height, t)
            positionRef.current = point
            setPosition(point)
            if (t < 1) {
              hopFrame = window.requestAnimationFrame(animate)
            } else {
              positionRef.current = to
              setPosition(to)
              setHopActive(false)
              const { baseLeft, baseTop } = limits(compact)
              setLandingFx({
                x: baseLeft + to.x + (compact ? 36 : 55),
                y: baseTop + to.y + (compact ? 96 : 144) - 30,
                id: ++landingSeq.current,
              })
              later(() => setLandingFx(null), 420)
              later(() => hop(index + 1), 100)
            }
          }
          hopFrame = window.requestAnimationFrame(animate)
        }
        hop(0)
      }, delay)
    }
    schedule(550)
    return () => { timers.forEach(window.clearTimeout); window.cancelAnimationFrame(hopFrame); setWalking(false); setHopActive(false) }
  }, [hidden, paused, menuOpen, chatOpen, compact, dragging, roamEpoch, activity])

  useEffect(() => {
    if (!['run', 'cheer', 'wake'].includes(pose) || hidden || dragging || paused) return
    const ground = positionRef.current
    const duration = pose === 'run' ? 560 : pose === 'cheer' ? 760 : 700
    const repeats = pose === 'run' ? 3 : pose === 'cheer' ? 2 : 1
    const fullDuration = duration * repeats
    const maxHeight = pose === 'run' ? (compact ? 54 : 82) : pose === 'cheer' ? (compact ? 72 : 112) : (compact ? 28 : 42)
    const height = Math.min(maxHeight, Math.max(0, limits(compact).baseTop + ground.y - 8))
    const start = performance.now()
    let frame = 0
    let landedCycles = 0
    const fxTimers: number[] = []
    const animate = (now: number) => {
      const elapsed = Math.min(fullDuration, now - start)
      const cycle = Math.min(repeats - 1, Math.floor(elapsed / duration))
      const progress = elapsed === fullDuration ? 1 : (elapsed - cycle * duration) / duration
      const point = slimeHopPosition(ground, ground, height, progress)
      positionRef.current = point
      setPosition(point)
      const completedCycles = Math.floor(elapsed / duration)
      if (completedCycles > landedCycles) {
        landedCycles = completedCycles
        const { baseLeft, baseTop } = limits(compact)
        const id = ++landingSeq.current
        setLandingFx({
          x: baseLeft + ground.x + (compact ? 36 : 55),
          y: baseTop + ground.y + (compact ? 96 : 144) - 30,
          id,
        })
        fxTimers.push(window.setTimeout(() => setLandingFx(current => current?.id === id ? null : current), 420))
      }
      if (elapsed < fullDuration) frame = window.requestAnimationFrame(animate)
    }
    frame = window.requestAnimationFrame(animate)
    return () => {
      window.cancelAnimationFrame(frame)
      fxTimers.forEach(window.clearTimeout)
      setLandingFx(null)
      if (!dragActive.current) { positionRef.current = ground; setPosition(ground) }
    }
  }, [pose, hidden, dragging, paused, compact])

  useEffect(() => {
    if (hidden || paused || menuOpen || chatOpen || dragging) return
    let next: number | undefined
    let clear: number | undefined
    const speak = () => {
      if (!messageRef.current && poseRef.current !== 'lift' && poseRef.current !== 'lift2') {
        let index = Math.floor(Math.random() * SAYINGS.length)
        if (index === lastSaying.current) index = (index + 1) % SAYINGS.length
        lastSaying.current = index
        setMessage(SAYINGS[index])
        clear = window.setTimeout(() => setMessage(value => value === SAYINGS[index] ? '' : value), 3200)
      }
      next = window.setTimeout(speak, 9000 + Math.random() * 5000)
    }
    next = window.setTimeout(speak, 4300 + Math.random() * 3500)
    return () => { window.clearTimeout(next); window.clearTimeout(clear) }
  }, [hidden, paused, menuOpen, chatOpen, dragging])

  useEffect(() => { setMenuOpen(false); setInteractionOpen(false); setSettingsOpen(false) }, [pathname])
  useEffect(() => {
    const onResize = () => { setMoveMs(0); setPosition(current => clampPosition(current, compact)) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [compact])

  useEffect(() => {
    if (hidden || paused) return
    let frame = 0
    const draw = () => {
      frame = 0
      const cursor = cursorRef.current
      const rect = figureRef.current?.getBoundingClientRect()
      if (cursor && rect && petRef.current) {
        const x = Math.max(-5, Math.min(5, (cursor.x - rect.left - rect.width / 2) / 30))
        const y = Math.max(-4, Math.min(4, (cursor.y - rect.top - rect.height * .5) / 40))
        petRef.current.style.setProperty('--xiaoman-gaze-x', x + 'px')
        petRef.current.style.setProperty('--xiaoman-gaze-y', y + 'px')
      }
      if (hopActive) frame = window.requestAnimationFrame(draw)
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      cursorRef.current = { x: event.clientX, y: event.clientY }
      if (!frame) frame = window.requestAnimationFrame(draw)
    }
    if (hopActive) frame = window.requestAnimationFrame(draw)
    window.addEventListener('pointermove', move, { passive: true })
    return () => { window.removeEventListener('pointermove', move); window.cancelAnimationFrame(frame) }
  }, [hidden, paused, hopActive])

  const hide = () => {
    setHidden(true); setMenuOpen(false); setInteractionOpen(false); setMessage('')
    window.localStorage.setItem(STORAGE_KEY, '1')
  }
  const show = () => {
    setHidden(false); setPose('wave'); setActivity('roam'); walkingSince.current = Date.now()
    window.localStorage.removeItem(STORAGE_KEY)
    window.clearTimeout(resetTimer.current)
    resetTimer.current = window.setTimeout(() => setPose('idle'), 2100)
  }
  const choosePose = (next: XiaomanPose) => {
    setMenuOpen(false); setInteractionOpen(false); setPaused(false); setMessage('')
    if (activity === 'sleeping' || activity === 'waking') { pendingPose.current = next; setActivity('waking'); return }
    setRoamEpoch(value => value + 1); setPose(next)
    window.clearTimeout(resetTimer.current)
    resetTimer.current = window.setTimeout(() => setPose('idle'), 2100)
  }
  const chooseSleep = () => {
    setMenuOpen(false); setInteractionOpen(false); setPaused(false); setMessage('')
    window.clearTimeout(resetTimer.current)
    if (activity !== 'sleeping') setActivity('sleeping')
  }
  const chooseWalk = () => {
    setMenuOpen(false); setInteractionOpen(false); setPaused(false); setMessage('')
    window.clearTimeout(resetTimer.current)
    if (activity === 'sleeping') { setActivity('waking'); return }
    if (activity === 'waking') return
    setPose('idle'); setRoamEpoch(value => value + 1); walkingSince.current = Date.now()
  }
  const beginDrag = () => {
    if (!dragStart.current || dragActive.current) return
    dragStart.current.position = renderedPosition()
    dragActive.current = true
    suppressClick.current = true
    setDragging(true); setMenuOpen(false); setInteractionOpen(false); setMessage('')
    setMoveMs(0); setPosition(dragStart.current.position)
    if (activity !== 'roam') { setActivity('roam'); walkingSince.current = Date.now() }
    window.clearTimeout(resetTimer.current)
    setPose('lift')
    window.clearInterval(liftTimer.current)
    liftTimer.current = window.setInterval(() => setPose(value => value === 'lift' ? 'lift2' : 'lift'), 260)
  }
  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    suppressClick.current = false
    window.clearTimeout(longPressTimer.current)
    dragStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, position: renderedPosition() }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    longPressTimer.current = window.setTimeout(beginDrag, 260)
  }
  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStart.current
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!dragActive.current && Math.hypot(dx, dy) > 8) beginDrag()
    if (dragActive.current) setPosition(clampPosition({ x: start.position.x + dx, y: start.position.y + dy }, compact))
  }
  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStart.current || event.pointerId !== dragStart.current.id) return
    window.clearTimeout(longPressTimer.current)
    dragStart.current = null
    if (!dragActive.current) return
    dragActive.current = false
    window.clearInterval(liftTimer.current)
    setDragging(false); setPose('idle'); setMessage('呜呜，轻一点嘛！')
    walkingSince.current = Date.now()
    window.clearTimeout(resetTimer.current)
    resetTimer.current = window.setTimeout(() => setMessage(''), 1500)
  }
  const onPointerCancel = () => {
    window.clearTimeout(longPressTimer.current)
    dragStart.current = null
    if (dragActive.current) { dragActive.current = false; window.clearInterval(liftTimer.current); setDragging(false); setPose('idle') }
  }

  const openChat = () => {
    setMenuOpen(false)
    setInteractionOpen(false)
    setSettingsOpen(false)
    setChatMounted(true)
    setChatOpen(true)
  }

  const onClickFigure = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    if (event.detail > 1) {
      setMenuOpen(false)
      setInteractionOpen(false)
      setSettingsOpen(false)
      return
    }
    if (!menuOpen) {
      setMoveMs(0)
      setPosition(renderedPosition())
      setWalking(false)
      setPose(activity === 'sleeping' ? 'sleep' : 'idle')
    } else {
      setInteractionOpen(false)
      setSettingsOpen(false)
    }
    setMenuOpen(value => !value)
  }

  if (hidden && !guidePinned) return <button className="xiaoman-restore" type="button" data-guide="xiaoman" onClick={show} aria-label="唤出小满">唤出小满 ✦</button>

  const nearLeft = limits(compact).baseLeft + position.x < 260
  const dockClass = 'xiaoman-dock' + (nearLeft ? ' xiaoman-near-left' : '') + (walking ? ' xiaoman-walking' : '') + (hopActive ? ' xiaoman-hopping' : '') + (facingRight ? ' xiaoman-facing-right' : '') + (dragging ? ' xiaoman-dragging' : '') + (guidePinned ? ' xiaoman-guide-pinned' : '')
  const dockStyle = { '--xiaoman-x': position.x + 'px', '--xiaoman-y': position.y + 'px', '--xiaoman-move-ms': moveMs + 'ms' } as CSSProperties
  const isCrying = pose === 'lift' || pose === 'lift2'
  return <>
  <div className={dockClass} style={dockStyle} ref={dockRef}>
    {message && <div className="xiaoman-bubble" aria-hidden="true">{message}</div>}
    {menuOpen && <div className="xiaoman-menu" aria-label="小满快捷菜单">
      {settingsOpen ? <>
        <button className="xiaoman-menu-back" type="button" onClick={() => setSettingsOpen(false)}>‹ 返回菜单</button>
        <strong>小满设置</strong>
        <button type="button" onClick={() => { setPaused(value => !value); setMenuOpen(false); setSettingsOpen(false) }}>{paused ? '继续自由活动' : '停在原地'}</button>
        <button type="button" onClick={hide}>暂时收起小满</button>
      </> : interactionOpen ? <>
        <button className="xiaoman-menu-back" type="button" onClick={() => setInteractionOpen(false)}>‹ 返回菜单</button>
        <strong>选择指定动作</strong>
        <p className="xiaoman-menu-description">执行所选动作后，小满会继续自由活动。</p>
        <div className="xiaoman-menu-group" aria-label="选择小满的姿势">
          <button type="button" onClick={() => choosePose('wave')}>晃一晃打招呼</button>
          <button type="button" onClick={() => choosePose('think')}>抬眼思考</button>
          <button type="button" onClick={() => choosePose('cheer')}>开心弹高</button>
          <button type="button" onClick={() => choosePose('offer')}>托起一本书</button>
          <button type="button" onClick={() => choosePose('gift')}>展示礼物</button>
          <button type="button" onClick={() => choosePose('run')}>连跳一下</button>
          <button type="button" onClick={chooseSleep}>原地睡一会儿</button>
          <button type="button" onClick={chooseWalk}>继续跳跃</button>
        </div>
      </> : <>
        <strong>小满</strong>
        <Button className="xiaoman-menu-entry" type="button" variant="ghost" onClick={() => setSettingsOpen(true)}><Settings2 size={16} />设置<span aria-hidden="true">›</span></Button>
        <Button className="xiaoman-menu-entry" type="button" variant="ghost" onClick={() => setInteractionOpen(true)}><Sparkles size={16} />互动<span aria-hidden="true">›</span></Button>
        <Button className="xiaoman-menu-entry" type="button" variant="ghost" onClick={() => { setMenuOpen(false); setChatMounted(true); setChatOpen(true) }}><MessageCircle size={16} />聊天<span aria-hidden="true">›</span></Button>
      </>}
    </div>}
    <div className={'xiaoman-character xiaoman-pose-' + pose + (paused ? ' xiaoman-still' : '')} ref={petRef}>
      <button className="xiaoman-figure" ref={figureRef} type="button" data-guide="xiaoman" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onDoubleClick={openChat} onClick={onClickFigure} aria-label="小满，单击打开快捷菜单，双击聊天，长按拖动" aria-expanded={menuOpen}>
        <span className="xiaoman-orb">
          <img className="xiaoman-body" src="/xiaoman/black-ball-body.png" alt="" draggable="false" />
          <span className="xiaoman-eye xiaoman-eye-left"><i className="xiaoman-pupil" /></span>
          <span className="xiaoman-eye xiaoman-eye-right"><i className="xiaoman-pupil" /></span>
          {isCrying && <><i className="xiaoman-tear xiaoman-tear-left" /><i className="xiaoman-tear xiaoman-tear-right" /></>}
        </span>
        {isCrying && <><i className="xiaoman-struggle xiaoman-struggle-left" /><i className="xiaoman-struggle xiaoman-struggle-right" /></>}
        {(pose === 'sleep' || pose === 'sleepReady') && <span className="xiaoman-symbol xiaoman-zzz" aria-hidden="true">Zzz</span>}
        {(pose === 'cheer' || pose === 'wave') && <span className="xiaoman-symbol xiaoman-sparkle" aria-hidden="true">✦</span>}
        {pose === 'think' && <span className="xiaoman-symbol xiaoman-question" aria-hidden="true">？</span>}
        {pose === 'offer' && <svg className="xiaoman-prop xiaoman-book" viewBox="0 0 70 54" aria-hidden="true"><path d="M5 10q15-7 30 3 15-10 30-3v35q-15-6-30 4Q20 39 5 45Z" fill="#fff9df" stroke="#d4ab56" strokeWidth="3" /><path d="M35 13v35M12 18q9-2 16 2M42 20q7-3 16-2" stroke="#d4ab56" strokeWidth="2" fill="none" /></svg>}
        {pose === 'gift' && <svg className="xiaoman-prop xiaoman-gift" viewBox="0 0 64 64" aria-hidden="true"><rect x="9" y="22" width="46" height="34" rx="5" fill="#fff1d1" stroke="#bf9758" strokeWidth="3" /><path d="M32 22v34M9 34h46" stroke="#4b87d5" strokeWidth="6" /><path d="M32 20C8 17 14 5 23 9c6 2 9 11 9 11Zm0 0C56 17 50 5 41 9c-6 2-9 11-9 11Z" fill="#77a8e8" stroke="#4b87d5" strokeWidth="2" /></svg>}
      </button>
    </div>
  </div>
  {landingFx && <span key={landingFx.id} className="xiaoman-land-fx" style={{ left: landingFx.x, top: landingFx.y }} aria-hidden="true">
    <i className="xiaoman-land-ring" />
    <i className="xiaoman-land-ring xiaoman-land-ring-inner" />
    <i className="xiaoman-land-puff xiaoman-land-puff-left" />
    <i className="xiaoman-land-puff xiaoman-land-puff-right" />
  </span>}
  {chatMounted && (
    <Suspense fallback={null}>
      <XiaomanChat open={chatOpen} onOpenChange={setChatOpen} onClosed={() => setChatMounted(false)} />
    </Suspense>
  )}
  </>
}


