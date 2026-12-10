import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Flag, LayoutDashboard, LogOut, MapPin, MessageCircle, ShieldCheck } from 'lucide-react'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { SiteHeader } from '../components/SiteHeader'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../components/ui/alert-dialog'
import { Avatar, AvatarFallback } from '../components/ui/avatar'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '../components/ui/card'
import { FieldError } from '../components/ui/field'
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '../components/ui/item'
import { Separator } from '../components/ui/separator'
import { Spinner } from '../components/ui/spinner'
import { openOnboardingGuide } from '../components/OnboardingGuide'

const profileLinks = [
  { path: '/activity', label: '我的流通', icon: LayoutDashboard },
  { path: '/messages', label: '消息', icon: MessageCircle },
  { path: '/my-reports', label: '举报与申诉', icon: Flag },
]

export function ProfilePage() {
  const { state, logout } = useAuth()
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)
  if (state.status !== 'authenticated') return null

  const { user } = state
  const links = user.is_admin
    ? [...profileLinks, { path: '/admin/reports', label: '举报管理', icon: ShieldCheck }]
    : profileLinks

  async function signOut() {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="page-width profile-v3">
        <h1>个人中心</h1>
        <Card className="profile-v3-card">
          <CardHeader className="profile-v3-header">
            <Avatar className="size-16"><AvatarFallback>{user.nickname.slice(0, 1)}</AvatarFallback></Avatar>
            <div>
              <h2>{user.nickname}</h2>
              <p><MapPin size={16} aria-hidden="true" />{user.campus}</p>
              <p>学号 <span>{user.student_no_masked}</span></p>
            </div>
          </CardHeader>
          <CardContent>
            <p className="profile-v3-hint">资料修改暂未开放。</p>
            <Separator />
            <nav className="profile-v3-nav" aria-label="个人中心入口">
              {links.map(({ path, label, icon: Icon }) => (
                <Item key={path} render={<Link to={path} />} className="profile-v3-link">
                  <ItemMedia><Icon size={18} aria-hidden="true" /></ItemMedia>
                  <ItemContent><ItemTitle>{label}</ItemTitle></ItemContent>
                  <ItemActions><ChevronRight size={17} aria-hidden="true" /></ItemActions>
                </Item>
              ))}
            </nav>
            <Button variant="outline" onClick={openOnboardingGuide}>重新查看新手指引</Button>
          </CardContent>
          <CardFooter>
            <Button variant="outline" onClick={() => { setError(null); setConfirmOpen(true) }}><LogOut size={16} />退出登录</Button>
          </CardFooter>
        </Card>
      </main>
      <AlertDialog open={confirmOpen} onOpenChange={open => { if (!submitting.current) setConfirmOpen(open) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认退出登录？</AlertDialogTitle>
            <AlertDialogDescription>退出后需要重新登录才能访问个人页面。</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <FieldError>{error}</FieldError>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void signOut()}>{busy && <Spinner />}确认退出</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
