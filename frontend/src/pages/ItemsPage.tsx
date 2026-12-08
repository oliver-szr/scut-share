import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Filter, PackageOpen, PackageSearch } from 'lucide-react'
import type { Item, ItemList } from '../api/items'
import { CAMPUSES, itemsApi } from '../api/items'
import { errorMessage } from '../api/client'
import { SiteHeader } from '../components/SiteHeader'
import { StorefrontHero1 } from '../components/storefront-hero-1'
import { ProductCategory1 } from '../components/product-category-1'
import { ProductCard1 } from '../components/product-card-1'
import { CategoryFilter1, type ViewMode } from '../components/category-filter-1'
import { ItemQuickPreview } from '../components/ItemQuickPreview'
import { Button } from '../components/ui/button'
import { Skeleton } from '../components/ui/skeleton'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '../components/ui/pagination'
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from '../components/ui/drawer'
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'

const modeNames: Record<string, string> = { sale: '二手出售', borrow: '免费借还', gift: '免费转赠' }
const modeOptions = [{ value: 'all', label: '全部' }, { value: 'sale', label: '二手出售' }, { value: 'borrow', label: '免费借还' }, { value: 'gift', label: '免费转赠' }]

export function ItemsPage() {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') ?? 'all'
  const category = params.get('category') ?? 'all'
  const campus = params.get('campus') ?? 'all'
  const keyword = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [list, setList] = useState<ItemList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [reload, setReload] = useState(0)
  const [view, setView] = useState<ViewMode>('grid')
  const [preview, setPreview] = useState<Item | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const catalogRef = useRef<HTMLElement>(null)
  const update = (key: string, value: string) => { const next = new URLSearchParams(params); if (!value || value === 'all') next.delete(key); else next.set(key, value); next.delete('page'); setParams(next) }
  const reset = () => setParams(new URLSearchParams())
  const hasFilters = mode !== 'all' || category !== 'all' || campus !== 'all' || Boolean(keyword)
  const tags = [{ key: 'mode', label: modeNames[mode] }, { key: 'category', label: category === 'all' ? '' : category }, { key: 'campus', label: campus === 'all' ? '' : campus }, { key: 'q', label: keyword ? `搜索：${keyword}` : '' }].filter(tag => tag.label) as { key: string; label: string }[]
  const pageHref = (number: number) => { const next = new URLSearchParams(params); next.set('page', String(number)); return `/?${next}` }
  const goPage = (event: React.MouseEvent<HTMLAnchorElement>, number: number) => { event.preventDefault(); if (number === page) return; const next = new URLSearchParams(params); next.set('page', String(number)); setParams(next); requestAnimationFrame(() => catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }
  const totalPages = list ? Math.ceil(list.total / list.page_size) : 0
  const visiblePages = Array.from(new Set([1, page - 1, page, page + 1, totalPages].filter(number => number >= 1 && number <= totalPages))).sort((a, b) => a - b)
  useEffect(() => { const controller = new AbortController(); setBusy(true); setError(null); itemsApi.list({ q: keyword, category: category === 'all' ? '' : category, campus: campus === 'all' ? '' : campus, mode: mode === 'all' ? '' : mode, page, page_size: 12 }, controller.signal).then(setList).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) }).finally(() => { if (!controller.signal.aborted) setBusy(false) }); return () => controller.abort() }, [keyword, category, campus, mode, page, reload])
  useEffect(() => { const restoreY = (location.state as { restoreY?: number } | null)?.restoreY; if (restoreY && !busy) requestAnimationFrame(() => window.scrollTo(0, restoreY)) }, [location.state, busy])
  return <div className="min-h-screen"><SiteHeader home /><main className="page-width discover-page" id="main">
    <header className="market-intro"><h1>校园集市</h1></header>
    <StorefrontHero1 activeMode={mode} onModeChange={value => update('mode', value)} />
    <div className="market-layout"><aside className="market-sidebar"><ProductCategory1 value={category} hasFilters={hasFilters} onChange={value => update('category', value)} onReset={reset} /></aside><section className="market-catalog" aria-label="物品列表" ref={catalogRef}>
      <div className="mobile-filter-trigger"><Button variant="outline" onClick={() => setDrawerOpen(true)}><Filter size={16} />筛选{tags.length ? ` · ${tags.length}` : ''}</Button></div>
      <CategoryFilter1 title={keyword ? '搜索结果' : modeNames[mode] ?? '全部物品'} count={list?.total ?? 0} campus={campus} tags={tags} view={view} onCampusChange={value => update('campus', value)} onRemove={key => update(key, 'all')} onViewChange={setView} />
      <div className={`market-results ${busy && list ? 'is-loading' : ''}`} aria-busy={busy}>
        {busy && list && <span className="market-loading-indicator">正在更新物品…</span>}
        {busy && !list ? <div className="discovery-grid">{Array.from({ length: 6 }, (_, index) => <div className="market-skeleton-card" key={index}><Skeleton className="aspect-[4/3] w-full rounded-lg" /><Skeleton className="mt-3 h-4 w-3/4" /><Skeleton className="mt-3 h-5 w-1/3" /><Skeleton className="mt-5 h-4 w-2/3" /></div>)}</div> : error ? <Empty className="market-empty" role="alert"><EmptyHeader><EmptyTitle>物品加载失败</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader><EmptyContent><Button onClick={() => setReload(value => value + 1)}>重试</Button></EmptyContent></Empty> : list?.items.length ? <motion.div layout className={`discovery-grid ${view === 'list' ? 'list-view' : ''}`}><AnimatePresence initial={false} mode="popLayout">{list.items.map((item, index) => <motion.div layout key={item.id} initial={{ opacity: 0, y: 10, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .2, delay: Math.min(index * .03, .18) }}><ProductCard1 item={item} view={view} onPreview={setPreview} /></motion.div>)}</AnimatePresence></motion.div> : <Empty className="market-empty"><EmptyHeader><EmptyMedia variant="icon">{hasFilters ? <PackageSearch /> : <PackageOpen />}</EmptyMedia><EmptyTitle>{hasFilters ? '没有找到符合条件的物品' : '集市还没有物品'}</EmptyTitle>{hasFilters && <EmptyDescription>试试其他关键词或筛选条件。</EmptyDescription>}</EmptyHeader><EmptyContent>{hasFilters ? <Button variant="outline" onClick={reset}>清除筛选</Button> : <Button nativeButton={false} render={<Link to="/items/new" />}>发布第一件物品</Button>}</EmptyContent></Empty>}
      </div>
      {!busy && !error && totalPages > 1 && <Pagination className="market-pagination"><PaginationContent><PaginationItem><PaginationPrevious href={pageHref(Math.max(1, page - 1))} text="上一页" aria-disabled={page <= 1} onClick={event => goPage(event, Math.max(1, page - 1))} /></PaginationItem>{visiblePages.map((number, index) => <span key={number} className="contents">{index > 0 && number - visiblePages[index - 1] > 1 && <PaginationItem><PaginationEllipsis /></PaginationItem>}<PaginationItem><PaginationLink href={pageHref(number)} isActive={number === page} onClick={event => goPage(event, number)}>{number}</PaginationLink></PaginationItem></span>)}<PaginationItem><PaginationNext href={pageHref(Math.min(totalPages, page + 1))} text="下一页" aria-disabled={page >= totalPages} onClick={event => goPage(event, Math.min(totalPages, page + 1))} /></PaginationItem></PaginationContent></Pagination>}
    </section></div>
  </main><ItemQuickPreview item={preview} onClose={() => setPreview(null)} />
  <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}><DrawerContent className="market-filter-drawer"><DrawerHeader><DrawerTitle>筛选物品</DrawerTitle></DrawerHeader><div className="market-drawer-fields"><label>流通方式</label><ToggleGroup value={[mode]} onValueChange={next => update('mode', next[0] ?? 'all')} className="market-drawer-modes">{modeOptions.map(option => <ToggleGroupItem key={option.value} value={option.value}>{option.label}</ToggleGroupItem>)}</ToggleGroup><ProductCategory1 value={category} hasFilters={false} onChange={value => update('category', value)} onReset={reset} /><label>校区</label><Select value={campus} onValueChange={value => update('campus', value ?? 'all')}><SelectTrigger><SelectValue>{campus === 'all' ? '全部校区' : campus}</SelectValue></SelectTrigger><SelectContent><SelectItem value="all">全部校区</SelectItem>{CAMPUSES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><DrawerFooter><Button variant="outline" onClick={reset}>清除筛选</Button><Button onClick={() => setDrawerOpen(false)}>查看结果</Button></DrawerFooter></DrawerContent></Drawer>
  </div>
}
