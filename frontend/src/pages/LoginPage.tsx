import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
} from 'lucide-react'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '../components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '../components/ui/input-group'
import { Spinner } from '../components/ui/spinner'

type LoginLocationState = {
  registered?: boolean
  student_no?: string
  from?: string
}

function safeReturnPath(value: unknown) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/'
}

export function LoginPage() {
  const { login, state } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state && typeof location.state === 'object')
    ? location.state as LoginLocationState
    : null
  const returnTo = safeReturnPath(locationState?.from)
  const [studentNo, setStudentNo] = useState(locationState?.student_no ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(studentNo.trim()) || !password || Array.from(password).length > 128) {
      setFieldError('请填写有效的学号和密码。')
      return
    }
    setBusy(true)
    setError(null)
    setFieldError(null)
    try {
      await login({ student_no: studentNo.trim(), password })
      navigate(returnTo, { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="登录华园易享" subtitle="使用学号和密码登录。">
      {state.message && (
        <Alert variant="destructive" className="auth-alert">
          <AlertTitle>登录状态已失效</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" className="auth-alert">
          <AlertTitle>登录失败</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form className="auth-form" onSubmit={submit} noValidate aria-label="登录">
        <FieldGroup>
          <Field data-invalid={Boolean(fieldError)}>
            <FieldLabel htmlFor="login-student-no">学号</FieldLabel>
            <InputGroup className="auth-input-group">
              <InputGroupAddon><GraduationCap size={17} /></InputGroupAddon>
              <InputGroupInput
                id="login-student-no"
                autoComplete="username"
                required
                value={studentNo}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? 'login-error' : undefined}
                onChange={event => {
                  setStudentNo(event.target.value)
                  setError(null)
                  setFieldError(null)
                }}
                placeholder="请输入学号"
              />
            </InputGroup>
          </Field>

          <Field data-invalid={Boolean(fieldError)}>
            <FieldLabel htmlFor="login-password">密码</FieldLabel>
            <InputGroup className="auth-input-group">
              <InputGroupAddon><LockKeyhole size={17} /></InputGroupAddon>
              <InputGroupInput
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? 'login-error' : undefined}
                onChange={event => {
                  setPassword(event.target.value)
                  setError(null)
                  setFieldError(null)
                }}
                placeholder="请输入密码"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-sm"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  title={showPassword ? '隐藏密码' : '显示密码'}
                  onClick={() => setShowPassword(value => !value)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <FieldError id="login-error">{fieldError}</FieldError>
          </Field>

          <Button className="auth-submit" disabled={busy} type="submit">
            {busy && <Spinner aria-hidden="true" />}{busy ? '正在登录…' : '登录'}
          </Button>
        </FieldGroup>
      </form>

      <p className="auth-switch">
        还没有账号？
        <Link to="/register" state={{ from: returnTo }}>注册</Link>
      </p>
    </AuthLayout>
  )
}
