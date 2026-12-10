import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { TooltipProvider } from './components/ui/tooltip'
import { AnimateUIProvider } from '@animate-ui/react/provider'
import { LayoutGroup } from 'motion/react'
import { FileQuestion } from 'lucide-react'
import { SiteHeader } from './components/SiteHeader'
import { XiaomanPet } from './components/XiaomanPet'
import { GuideRoot } from './components/OnboardingGuide'
import { buttonVariants } from './components/ui/button'
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from './components/ui/empty'
import { Toaster } from './components/ui/sonner'
import { Spinner } from './components/ui/spinner'

const ProfilePage = lazy(() => import('./pages/ProfilePage').then(module => ({ default: module.ProfilePage })))
const ItemDetailPage = lazy(() => import('./pages/ItemDetailPage').then(module => ({ default: module.ItemDetailPage })))
const ItemFormPage = lazy(() => import('./pages/ItemFormPage').then(module => ({ default: module.ItemFormPage })))
const MessagesPage = lazy(() => import('./pages/MessagesPage').then(module => ({ default: module.MessagesPage })))
const ReportsPage = lazy(() => import('./pages/ReportsPage').then(module => ({ default: module.ReportsPage })))
const WorkbenchPage = lazy(() => import('./pages/WorkbenchPage').then(module => ({ default: module.WorkbenchPage })))

function ActivityRedirect({ tab }: { tab?: string }) {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  if (tab) params.set('tab', tab)
  if (!params.get('tab')) params.set('tab', 'trades')
  return <Navigate to={`/activity?${params.toString()}`} replace />
}

function RouteLoading() {
  return (
    <main className="route-loading" role="status" aria-label="正在加载页面">
      <Spinner aria-hidden="true" />
      <span>正在加载…</span>
    </main>
  )
}

function NotFound() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="page-width not-found-page">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileQuestion /></EmptyMedia>
            <EmptyTitle><h1>页面不存在</h1></EmptyTitle>
          </EmptyHeader>
          <EmptyContent>
            <Link className={buttonVariants({ className: 'not-found-return' })} to="/">返回集市</Link>
          </EmptyContent>
        </Empty>
      </main>
    </div>
  )
}

export default function AppRoutes() {
  const location = useLocation()
  return (
    <AuthProvider><AnimateUIProvider tempo={0.85}><TooltipProvider><LayoutGroup>
      <XiaomanPet />
      <GuideRoot />
      <Suspense fallback={<RouteLoading />}>
        <Routes location={location}>
          <Route path="/" element={<App />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/items" element={<App />} />
          <Route path="/items/:id" element={<ItemDetailPage />} />
          <Route path="/items/new" element={<ProtectedRoute><ItemFormPage /></ProtectedRoute>} />
          <Route path="/my-items" element={<ProtectedRoute><ActivityRedirect tab="items" /></ProtectedRoute>} />
          <Route path="/my-trades" element={<ProtectedRoute><ActivityRedirect tab="trades" /></ProtectedRoute>} />
          <Route path="/my-borrows" element={<ProtectedRoute><ActivityRedirect tab="borrows" /></ProtectedRoute>} />
          <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
          <Route path="/my-reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
          <Route path="/admin/reports" element={<ProtectedRoute><ReportsPage admin /></ProtectedRoute>} />
          <Route path="/my-gifts" element={<ProtectedRoute><ActivityRedirect tab="gifts" /></ProtectedRoute>} />
          <Route path="/my-flow" element={<ProtectedRoute><ActivityRedirect /></ProtectedRoute>} />
          <Route path="/activity" element={<ProtectedRoute><WorkbenchPage /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toaster id="report-feedback" position="top-center" richColors />
    </LayoutGroup></TooltipProvider></AnimateUIProvider></AuthProvider>
  )
}
