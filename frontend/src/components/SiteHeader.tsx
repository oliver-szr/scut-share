import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { BottomNavigation, BottomNavigationHighlight, BottomNavigationHighlightItem, BottomNavigationItem, BottomNavigationLabel } from '@animate-ui/react/primitives/bottom-navigation'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { ChevronDown, Compass, Flag, LogOut, MessageCircle, Plus, Repeat2, Search, ShieldCheck, UserRound, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { conversationReadEvent, conversationsApi } from '../api/conversations'
import { Button } from './ui/button'
import { Avatar, AvatarFallback } from './ui/avatar'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './ui/input-group'
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from './ui/navigation-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'

export function SiteHeader({ home = false }: { home?: boolean }) {
  const { state, logout, refresh } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobile, setMobile] = useState(() => window.innerWidth <= 680)
  const [searchTerm, setSearchTerm] = useState(() => new URLSearchParams(location.search).get('q') ?? '')
  const [unread, setUnread] = useState(0)
  const userId = state.status === 'authenticated' ? state.user.id : null
  useEffect(() => {
    setUnread(0)
    if (userId === null) return
    let request: AbortController | undefined
    const refreshUnread = () => {
      if (document.hidden) return
      request?.abort()
      const current = request = new AbortController()
      void conversationsApi.unreadCount(current.signal).then(({ count }) => {
        if (!current.signal.aborted && Number.isSafeInteger(count) && count >= 0) setUnread(count)
      }).catch(() => {})
    }
    refreshUnread()
    const timer = window.setInterval(refreshUnread, 8000)
    document.addEventListener('visibilitychange', refreshUnread)
    window.addEventListener(conversationReadEvent, refreshUnread)
    return () => {
      request?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshUnread)
      window.removeEventListener(conversationReadEvent, refreshUnread)
    }
  }, [userId])
  useEffect(() => { const update = () => setMobile(window.innerWidth <= 680); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update) }, [])
  useEffect(() => setSearchTerm(new URLSearchParams(location.search).get('q') ?? ''), [location.search])
  const search = (event: FormEvent) => { event.preventDefault(); const next = new URLSearchParams(home ? location.search : ''); if (searchTerm.trim()) next.set('q', searchTerm.trim()); else next.delete('q'); next.delete('page'); navigate(`/${next.size ? `?${next}` : ''}`) }
  const clearSearch = () => { setSearchTerm(''); const next = new URLSearchParams(location.search); next.delete('q'); next.delete('page'); navigate(`${home ? location.pathname : '/'}${next.size ? `?${next}` : ''}`) }
  const active = location.pathname.startsWith('/messages') ? 'messages' : location.pathname === '/activity' || location.pathname.startsWith('/my-') ? 'flow' : location.pathname === '/items/new' ? 'publish' : ['/profile', '/login', '/register'].includes(location.pathname) ? 'account' : 'discover'
  const navigation = [
    { id: 'discover', to: '/', label: '发现', Icon: Compass },
    { id: 'flow', to: '/activity', label: '我的流通', Icon: Repeat2 },
    { id: 'messages', to: '/messages', label: '消息', Icon: MessageCircle },
  ]
  const account = state.status === 'authenticated' ? state.user : null
  const unreadBadge = userId !== null && unread > 0
    ? <span className="message-unread" aria-label={unread + ' 条未读消息'}>{unread > 99 ? '99+' : unread}</span>
    : null
  return <>
    <header className="site-header"><div className="page-width header-inner">
      <Button nativeButton={false} render={<Link to="/" aria-label="华园易享首页" />} variant="ghost" className="brand-button"><span className="brand-symbol-new"><Repeat2 size={20} /></span><span className="brand-name">华园易享</span></Button>
      <form className="header-search-form" role="search" onSubmit={search} data-guide="search"><InputGroup className="header-input-group"><InputGroupInput aria-label="搜索物品" placeholder="搜索校园好物" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} /><InputGroupAddon align="inline-start"><Search size={18} /></InputGroupAddon>{searchTerm && <InputGroupAddon align="inline-end"><motion.span whileTap={{ scale: .9 }}><InputGroupButton size="icon-sm" aria-label="清除搜索" onClick={clearSearch}><X size={16} /></InputGroupButton></motion.span></InputGroupAddon>}</InputGroup></form>
      <Highlight controlledItems value={active} className="header-nav-highlight"><NavigationMenu className="header-main-menu"><NavigationMenuList>{navigation.map(({ id, to, label, Icon }) => <NavigationMenuItem key={id}><HighlightItem value={id}><NavigationMenuLink render={<Link to={to} data-guide={id === 'flow' ? 'activity' : id} />} className="header-nav-link" data-current={active === id}><Icon size={18} />{label}{id === 'messages' && unreadBadge}</NavigationMenuLink></HighlightItem></NavigationMenuItem>)}</NavigationMenuList></NavigationMenu></Highlight>
      <div className="header-actions"><motion.div whileTap={{ scale: .97 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }}><Button nativeButton={false} render={<Link to="/items/new" data-guide="publish" />} className="header-publish"><Plus size={18} />发布物品</Button></motion.div>
        {account ? <DropdownMenu><DropdownMenuTrigger className="account-trigger"><Avatar><AvatarFallback>{account.nickname.slice(0, 1)}</AvatarFallback></Avatar><span className="account-name">{account.nickname}</span><ChevronDown size={15} className="account-chevron" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="account-menu"><div className="account-menu-heading"><Avatar><AvatarFallback>{account.nickname.slice(0, 1)}</AvatarFallback></Avatar><div><strong>{account.nickname}</strong><small>{account.campus}</small></div></div><DropdownMenuSeparator /><DropdownMenuItem onClick={() => navigate('/profile')}>个人资料</DropdownMenuItem><DropdownMenuItem onClick={() => navigate('/my-reports')}><Flag size={16} />举报与申诉</DropdownMenuItem>{account.is_admin && <DropdownMenuItem onClick={() => navigate('/admin/reports')}><ShieldCheck size={16} />举报管理</DropdownMenuItem>}<DropdownMenuSeparator /><DropdownMenuItem onClick={() => void logout().then(() => navigate('/login'))}><LogOut size={16} />退出登录</DropdownMenuItem></DropdownMenuContent></DropdownMenu> : state.status === 'unavailable' ? <Button variant="ghost" onClick={() => void refresh()}>重试登录状态</Button> : <Button nativeButton={false} render={<Link to="/login" />} variant="ghost" className="header-login">登录</Button>}
      </div>
    </div></header>
    {mobile && <BottomNavigation value={active} className="mobile-bottom-nav"><BottomNavigationHighlight className="mobile-bottom-highlight">{[
      { value: 'discover', to: '/', label: '发现', Icon: Compass }, { value: 'flow', to: '/activity', label: '流通', Icon: Repeat2 }, { value: 'publish', to: '/items/new', label: '发布', Icon: Plus }, { value: 'messages', to: '/messages', label: '消息', Icon: MessageCircle }, { value: 'account', to: account ? '/profile' : '/login', label: '我的', Icon: UserRound },
    ].map(({ value, to, label, Icon }) => <BottomNavigationHighlightItem key={value} value={value}><BottomNavigationItem value={value} asChild><Link to={to} data-guide={value === 'flow' ? 'activity' : value} className={value === 'messages' ? 'mobile-message-link' : undefined}><Icon size={20} /><BottomNavigationLabel>{label}</BottomNavigationLabel>{value === 'messages' && unreadBadge}</Link></BottomNavigationItem></BottomNavigationHighlightItem>)}</BottomNavigationHighlight></BottomNavigation>}
  </>
}
