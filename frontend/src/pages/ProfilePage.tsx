import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { AuthLayout } from '../components/AuthLayout'
import { InfoHint } from '../components/InfoHint'
import { Avatar, AvatarFallback } from '../components/ui/avatar'
import { MessageCircle, LayoutDashboard, Flag, ShieldCheck, LogOut } from 'lucide-react'
import { Button } from '../components/ui/button'

export function ProfilePage() {
  const { state, logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (state.status !== 'authenticated') return null

  const signOut = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }

  return (
    <AuthLayout title="个人资料" subtitle="账号信息">
      <div className="profile-identity"><Avatar><AvatarFallback>{state.user.nickname.slice(0, 1)}</AvatarFallback></Avatar><div><strong>{state.user.nickname}</strong><span>{state.user.campus}</span></div></div>
      <dl className="profile-details">
        <div><dt>昵称</dt><dd>{state.user.nickname}</dd></div>
        <div><dt>所属校区</dt><dd>{state.user.campus}</dd></div>
        <div><dt>学号（已脱敏）</dt><dd>{state.user.student_no_masked}</dd></div>
      </dl>
      <InfoHint text="学号仅用于登录，公开资料不展示。" />
      <div className="profile-nav"><Link to="/activity"><LayoutDashboard size={18} />我的流通</Link><Link to="/messages"><MessageCircle size={18} />消息</Link><Link to="/my-reports"><Flag size={18} />举报与申诉</Link>{state.user.is_admin && <Link to="/admin/reports"><ShieldCheck size={18} />举报管理</Link>}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button variant="outline" className="signout-button" type="button" disabled={busy} onClick={() => void signOut()}><LogOut size={16} />{busy ? '正在退出…' : '退出登录'}</Button>
      <InfoHint text="资料修改、头像上传和密码修改功能开发中。" />
    </AuthLayout>
  )
}
