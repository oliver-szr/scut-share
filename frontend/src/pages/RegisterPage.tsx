import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
  UserRound,
} from 'lucide-react'
import { ApiError, errorMessage } from '../api/client'
import { authApi, CAMPUSES } from '../api/auth'
import type { Campus, RegistrationInput } from '../api/auth'
import { validateRegistration } from '../auth/validation'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '../components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '../components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'
import { Spinner } from '../components/ui/spinner'

type AuthLocationState = { from?: string }

function safeReturnPath(value: unknown) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/'
}

type FieldName = keyof RegistrationInput

export function RegisterPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state && typeof location.state === 'object')
    ? location.state as AuthLocationState
    : null
  const returnTo = safeReturnPath(locationState?.from)
  const [input, setInput] = useState<RegistrationInput>({
    nickname: '',
    student_no: '',
    campus: '',
    password: '',
  })
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)

  const change = <Key extends FieldName>(key: Key, value: RegistrationInput[Key]) => {
    setInput(previous => ({ ...previous, [key]: value }))
    setErrors(previous => ({ ...previous, [key]: undefined }))
    setError(null)
  }

  const validateField = (key: FieldName) => {
    const validation = validateRegistration(input)
    setErrors(previous => ({ ...previous, [key]: validation[key] }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const validation = validateRegistration(input)
    setErrors(validation)
    setError(null)
    if (Object.keys(validation).length) return
    setBusy(true)
    try {
      await authApi.register({
        ...input,
        nickname: input.nickname.trim(),
        student_no: input.student_no.trim(),
      })
      toast.success('注册成功，请登录')
      navigate('/login', {
        replace: true,
        state: {
          registered: true,
          student_no: input.student_no.trim(),
          from: returnTo,
        },
      })
    } catch (failure) {
      const message = errorMessage(failure)
      if (failure instanceof ApiError && failure.status === 409) {
        setErrors(previous => ({ ...previous, student_no: message }))
      } else {
        setError(message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="创建账号" subtitle="填写基础信息，使用学号登录。">
      {error && (
        <Alert variant="destructive" className="auth-alert">
          <AlertTitle>注册失败</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form className="auth-form" onSubmit={submit} noValidate aria-label="注册">
        <FieldGroup>
          <Field data-invalid={Boolean(errors.nickname)}>
            <FieldLabel htmlFor="nickname">昵称</FieldLabel>
            <InputGroup className="auth-input-group">
              <InputGroupAddon><UserRound size={17} /></InputGroupAddon>
              <InputGroupInput
                id="nickname"
                autoComplete="nickname"
                required
                value={input.nickname}
                aria-invalid={Boolean(errors.nickname)}
                aria-describedby={errors.nickname ? 'nickname-error' : undefined}
                onChange={event => change('nickname', event.target.value)}
                onBlur={() => validateField('nickname')}
                placeholder="请输入昵称"
              />
            </InputGroup>
            <FieldDescription>昵称为 2 至 30 个字符。</FieldDescription>
            <FieldError id="nickname-error">{errors.nickname}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errors.student_no)}>
            <FieldLabel htmlFor="student-no">学号</FieldLabel>
            <InputGroup className="auth-input-group">
              <InputGroupAddon><GraduationCap size={17} /></InputGroupAddon>
              <InputGroupInput
                id="student-no"
                autoComplete="username"
                required
                value={input.student_no}
                aria-invalid={Boolean(errors.student_no)}
                aria-describedby={errors.student_no ? 'student-error' : 'student-help'}
                onChange={event => change('student_no', event.target.value)}
                onBlur={() => validateField('student_no')}
                placeholder="3 至 32 位字母、数字或 _ -"
              />
            </InputGroup>
            <FieldDescription id="student-help">学号仅用于登录，不公开展示；注册不代表学校官方认证。</FieldDescription>
            <FieldError id="student-error">{errors.student_no}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errors.campus)}>
            <FieldLabel htmlFor="campus">所属校区</FieldLabel>
            <Select
              value={input.campus || null}
              onValueChange={value => change('campus', (value ?? '') as Campus | '')}
            >
              <SelectTrigger
                id="campus"
                className="auth-select"
                aria-invalid={Boolean(errors.campus)}
                aria-describedby={errors.campus ? 'campus-error' : undefined}
              >
                <SelectValue placeholder="请选择校区" />
              </SelectTrigger>
              <SelectContent>
                {CAMPUSES.map(campus => <SelectItem key={campus} value={campus}>{campus}</SelectItem>)}
              </SelectContent>
            </Select>
            <FieldError id="campus-error">{errors.campus}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errors.password)}>
            <FieldLabel htmlFor="password">密码</FieldLabel>
            <InputGroup className="auth-input-group">
              <InputGroupAddon><LockKeyhole size={17} /></InputGroupAddon>
              <InputGroupInput
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={input.password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : 'password-help'}
                onChange={event => change('password', event.target.value)}
                onBlur={() => validateField('password')}
                placeholder="8 至 128 个字符"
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
            <FieldDescription id="password-help">密码为 8 至 128 个字符，空格会保留。</FieldDescription>
            <FieldError id="password-error">{errors.password}</FieldError>
          </Field>

          <Button className="auth-submit" disabled={busy} type="submit">
            {busy && <Spinner aria-hidden="true" />}{busy ? '正在注册…' : '注册账号'}
          </Button>
        </FieldGroup>
      </form>

      <p className="auth-switch">
        已有账号？
        <Link to="/login" state={{ from: returnTo }}>登录</Link>
      </p>
    </AuthLayout>
  )
}
