import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '../components/ui/spinner'
import { useAuth } from './AuthContext'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { state, refresh } = useAuth()
  const location = useLocation()

  if (state.status === 'loading') {
    return (
      <main className="auth-session-loading" role="status" aria-label="正在恢复登录状态">
        <Spinner aria-hidden="true" />
        <span>正在恢复登录状态…</span>
      </main>
    )
  }

  if (state.status === 'anonymous') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  if (state.status === 'unavailable') {
    return (
      <main className="auth-session-loading">
        <p role="alert">{state.message}</p>
        <button className="text-button" type="button" onClick={() => void refresh()}>重新连接</button>
        <Link to="/">返回首页</Link>
      </main>
    )
  }

  return children
}
