import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MapPin, PackageOpen } from 'lucide-react'
import { itemsApi, imageUrl, type Item } from '@/api/items'
import { priceText, statusLabels } from './product-card-1'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from './ui/carousel'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from './ui/drawer'
import { Skeleton } from './ui/skeleton'

export function ItemQuickPreview({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const [detail, setDetail] = useState<Item | null>(null)
  const [mobile, setMobile] = useState(() => window.innerWidth <= 680)
  const location = useLocation()
  useEffect(() => { const update = () => setMobile(window.innerWidth <= 680); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update) }, [])
  useEffect(() => { if (!item) { setDetail(null); return } const controller = new AbortController(); setDetail(null); itemsApi.get(item.id, controller.signal).then(setDetail).catch(() => { if (!controller.signal.aborted) setDetail(item) }); return () => controller.abort() }, [item])
  const shown = detail ?? item
  const content = shown && <div className="quick-preview-body"><div className="quick-preview-gallery">{shown.images.length ? <Carousel className="quick-preview-carousel"><CarouselContent>{shown.images.map(image => <CarouselItem key={image.id}><img src={imageUrl(image.url)} alt={shown.title} /></CarouselItem>)}</CarouselContent>{shown.images.length > 1 && <><CarouselPrevious className="quick-preview-prev" /><CarouselNext className="quick-preview-next" /></>}</Carousel> : <div className="quick-preview-placeholder"><PackageOpen size={56} strokeWidth={1.3} /><span>暂无实拍图</span></div>}</div><div className="quick-preview-info"><Badge variant="secondary">{shown.category}</Badge><h2>{shown.title}</h2><div className="quick-preview-price"><strong>{shown.mode === 'sale' ? <><small>¥</small>{priceText(shown).slice(1)}</> : priceText(shown)}</strong><Badge variant="outline">{statusLabels[shown.availability]}</Badge></div><p className="quick-preview-meta"><MapPin size={16} />{shown.campus}<span>·</span>{shown.owner.nickname}</p><p className="quick-preview-description">{shown.description}</p><Button nativeButton={false} render={<Link to={`/items/${shown.id}`} state={{ from: `${location.pathname}${location.search}`, scrollY: window.scrollY }} />} className="quick-preview-detail">查看完整详情</Button></div></div>
  if (mobile) return <Drawer open={Boolean(item)} onOpenChange={open => { if (!open) onClose() }}><DrawerContent className="quick-preview-drawer"><DrawerHeader><DrawerTitle>{shown?.title ?? '物品预览'}</DrawerTitle></DrawerHeader>{detail || !item ? content : <Skeleton className="h-72" />}</DrawerContent></Drawer>
  return <Dialog open={Boolean(item)} onOpenChange={open => { if (!open) onClose() }}><DialogContent className="quick-preview-dialog"><DialogTitle className="sr-only">{shown?.title ?? '物品预览'}</DialogTitle>{detail || !item ? content : <Skeleton className="h-80" />}</DialogContent></Dialog>
}
