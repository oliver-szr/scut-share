import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Button } from '../components/ui/button'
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
        <Alert variant="destructive" className="auth-session-error">
          <AlertTitle>无法恢复登录状态</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => void refresh()}>重试</Button>
        <Link to="/">返回集市</Link>
      </main>
    )
  }

  return children
}
