import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocation, useNavigate } from 'react-router-dom'
import { guideApi } from '../api/guide'
import { useAuth } from '../auth/AuthContext'
import { Button } from './ui/button'
import { FieldError } from './ui/field'
import { Spinner } from './ui/spinner'
import { XIAOMAN_GUIDE_PIN_EVENT } from './xiaoman-events'

const REPLAY_EVENT = 'scut-share:replay-guide'
const CARD_MARGIN = 16

const steps = [
  { target: 'modes', title: '认识华园易享', description: '从二手出售、免费借还和免费转赠三种流通方式开始。' },
  { target: 'search', title: '找到需要的物品', description: '输入关键词，并按分类和校区筛选校园里的物品。' },
  { target: 'publish', title: '发布你的物品', description: '填写名称、分类、描述和图片，右侧会实时显示卡片效果。' },
  { target: 'activity', title: '查看我的流通', description: '交易、借还、转赠和我的发布都集中在“我的流通”。' },
  { target: 'messages', title: '及时查看消息', description: '业务通知和双方沟通都会出现在这里，未读数量会显示在入口旁。' },
  { target: 'xiaoman', title: '随时问问小满', description: '需要推荐物品或检查发布状态时，可以随时打开小满。' },
] as const

type Rect = { left: number; top: number; width: number; height: number }

export function openOnboardingGuide() {
  window.dispatchEvent(new Event(REPLAY_EVENT))
}

function visibleTarget(name: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-guide="${name}"]`))
    .find(element => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }) ?? null
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

export function OnboardingGuide({
  open,
  onOpenChange,
  onComplete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => Promise<void>
}) {
  const [index, setIndex] = useState(0)
  const [target, setTarget] = useState<Rect | null>(null)
  const [position, setPosition] = useState({ left: CARD_MARGIN, top: CARD_MARGIN })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  const measure = useCallback(() => {
    const element = visibleTarget(steps[index].target)
    const card = cardRef.current
    const cardWidth = card?.offsetWidth || 360
    const cardHeight = card?.offsetHeight || 240
    if (!element) {
      setTarget(null)
      setPosition({
        left: Math.max(CARD_MARGIN, (window.innerWidth - cardWidth) / 2),
        top: Math.max(CARD_MARGIN, (window.innerHeight - cardHeight) / 2),
      })
      return
    }
    const rect = element.getBoundingClientRect()
    const padding = 8
    setTarget({
      left: Math.max(8, rect.left - padding),
      top: Math.max(8, rect.top - padding),
      width: Math.min(window.innerWidth - 16, rect.width + padding * 2),
      height: Math.min(window.innerHeight - 16, rect.height + padding * 2),
    })
    const below = rect.bottom + CARD_MARGIN
    const above = rect.top - cardHeight - CARD_MARGIN
    const top = below + cardHeight <= window.innerHeight - CARD_MARGIN
      ? below
      : above >= CARD_MARGIN
        ? above
        : clamp(rect.bottom + CARD_MARGIN, CARD_MARGIN, window.innerHeight - cardHeight - CARD_MARGIN)
    setPosition({
      left: clamp(rect.left + rect.width / 2 - cardWidth / 2, CARD_MARGIN, window.innerWidth - cardWidth - CARD_MARGIN),
      top,
    })
  }, [index])

  useLayoutEffect(() => {
    if (!open) return
    requestAnimationFrame(() => {
      visibleTarget(steps[index].target)?.scrollIntoView({
        block: 'center',
        inline: 'center',
        behavior: 'smooth',
      })
      measure()
    })
  }, [index, measure, open])

  useEffect(() => {
    if (!open) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const update = () => measure()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    const observer = new MutationObserver(update)
    observer.observe(document.body, { childList: true, subtree: true })
    requestAnimationFrame(() => cardRef.current?.focus())
    requestAnimationFrame(update)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      observer.disconnect()
      previousFocus.current?.focus()
    }
  }, [measure, open])

  useEffect(() => {
    if (!open) {
      setIndex(0)
      setBusy(false)
      setError(null)
    }
  }, [open])

  useEffect(() => {
    if (!open || steps[index].target !== 'xiaoman') return
    window.dispatchEvent(new CustomEvent(XIAOMAN_GUIDE_PIN_EVENT, { detail: { active: true } }))
    return () => {
      window.dispatchEvent(new CustomEvent(XIAOMAN_GUIDE_PIN_EVENT, { detail: { active: false } }))
    }
  }, [index, open])

  async function finish() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onComplete()
      onOpenChange(false)
    } catch {
      setError('指引状态保存失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  function move(direction: number) {
    const next = index + direction
    if (next < 0) return
    if (next >= steps.length) {
      void finish()
      return
    }
    setIndex(next)
  }

  function trapFocus(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      void finish()
      return
    }
    if (event.key !== 'Tab' || !cardRef.current) return
    const focusable = Array.from(cardRef.current.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ))
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const current = focusable.indexOf(document.activeElement as HTMLElement)
    if (current === -1) {
      event.preventDefault()
      const next = event.shiftKey ? last : first
      next.focus()
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const step = steps[index]
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="guide-layer"
          role="dialog"
          aria-modal="true"
          aria-label="新手指引"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onKeyDown={trapFocus}
        >
          {!target && <div className="guide-dim" aria-hidden="true" />}
          {target && (
            <motion.div
              className="guide-spotlight"
              aria-hidden="true"
              initial={false}
              animate={target}
              transition={{ type: 'spring', stiffness: 330, damping: 30 }}
            />
          )}
          <motion.div
            ref={cardRef}
            className="guide-card"
            tabIndex={-1}
            initial={false}
            animate={position}
            transition={{ type: 'spring', stiffness: 310, damping: 29 }}
          >
            <div className="guide-card-heading">
              <span>{index + 1} / {steps.length}</span>
              <Button variant="ghost" size="icon-sm" onClick={() => void finish()} disabled={busy} aria-label="关闭新手指引">
                <X size={16} />
              </Button>
            </div>
            <AnimatePresence initial={false}>
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: .16 }}
              >
                <h2>{step.title}</h2>
                <p>{step.description}</p>
              </motion.div>
            </AnimatePresence>
            {error && <FieldError>{error}</FieldError>}
            <div className="guide-actions">
              <Button variant="ghost" onClick={() => void finish()} disabled={busy}>跳过指引</Button>
              <div>
                {index > 0 && (
                  <Button variant="outline" onClick={() => move(-1)} disabled={busy}>
                    <ChevronLeft size={16} />上一步
                  </Button>
                )}
                <Button onClick={() => move(1)} disabled={busy}>
                  {busy && <Spinner />}
                  {index === steps.length - 1 ? '开始使用' : '下一步'}
                  {index < steps.length - 1 && <ChevronRight size={16} />}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function GuideRoot() {
  const { state, markGuideCompleted } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const userId = state.status === 'authenticated' ? state.user.id : null
  const completed = state.status === 'authenticated' ? state.user.guide_completed !== false : true

  useEffect(() => {
    if (userId === null) {
      setOpen(false)
    } else if (!completed) {
      setOpen(true)
    }
  }, [completed, userId])

  useEffect(() => {
    const replay = () => setOpen(true)
    window.addEventListener(REPLAY_EVENT, replay)
    return () => window.removeEventListener(REPLAY_EVENT, replay)
  }, [])

  useEffect(() => {
    if (open && location.pathname !== '/') navigate('/', { replace: true })
  }, [location.pathname, navigate, open])

  return (
    <OnboardingGuide
      open={open}
      onOpenChange={setOpen}
      onComplete={async () => {
        await guideApi.complete()
        markGuideCompleted()
      }}
    />
  )
}
