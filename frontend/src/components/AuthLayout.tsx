import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Repeat2 } from 'lucide-react'
import { Button } from './ui/button'
import { Toaster } from './ui/sonner'

export function AuthLayout({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <div className="page-width auth-topbar-inner">
          <Button
            nativeButton={false}
            render={<Link to="/" aria-label="华园易享首页" />}
            variant="ghost"
            className="brand-button"
          >
            <span className="brand-symbol-new"><Repeat2 size={20} /></span>
            <span className="brand-name">华园易享</span>
          </Button>
        </div>
      </header>

      <main className="page-width auth-shell">
        <aside className="auth-brand-panel" aria-hidden="true">
          <div className="auth-brand-collage">
            <div className="auth-brand-photo auth-brand-photo-main">
              <img src="/home/camera.jpg" alt="" />
            </div>
            <div className="auth-brand-photo auth-brand-photo-small auth-brand-photo-top">
              <img src="/home/borrow.jpg" alt="" />
            </div>
            <div className="auth-brand-photo auth-brand-photo-small auth-brand-photo-bottom">
              <img src="/home/gift.jpg" alt="" />
            </div>
          </div>
        </aside>

        <section className="auth-panel" aria-labelledby="auth-title">
          <motion.div
            className="auth-panel-inner"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: .22, ease: 'easeOut' }}
          >
            <h1 id="auth-title">{title}</h1>
            {children}
          </motion.div>
        </section>
      </main>
      <Toaster position="top-center" richColors />
    </div>
  )
}
