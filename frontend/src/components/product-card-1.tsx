import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bike, BookOpen, Boxes, Camera, Dumbbell, Eye, Gamepad2, Headphones, House, LampDesk, Laptop, MapPin, PackageOpen, PenLine } from 'lucide-react'
import { motion } from 'motion/react'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AspectRatio } from '@/components/ui/aspect-ratio'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { imageUrl, type Item, type Category } from '@/api/items'

const categoryIcons = { '教材资料': BookOpen, '数码配件': Laptop, '生活用品': House, '运动户外': Dumbbell, '兴趣娱乐': Gamepad2, '其他': Boxes }
const supportingIcons = { '教材资料': PenLine, '数码配件': Headphones, '生活用品': LampDesk, '运动户外': Bike, '兴趣娱乐': Camera, '其他': PackageOpen }
export const modeLabels = { sale: '二手出售', borrow: '免费借还', gift: '免费转赠' }
export const statusLabels = { available: '可申请', reserved: '已预留', sold: '已售出', gifted: '已赠送', borrowed: '借用中', return_pending: '待确认归还', unavailable: '不可申请' }
export function priceText(item: Item) { if (item.mode === 'borrow') return '免费借用'; if (item.mode === 'gift') return '免费领取'; if (item.price_cents === null) return '待定价'; const price = item.price_cents / 100; return `¥${price % 1 === 0 ? price.toFixed(0) : price.toFixed(2)}` }
export function CategoryPlaceholder({ category }: { category: Category }) { const Icon = categoryIcons[category] ?? PackageOpen; const SupportingIcon = supportingIcons[category] ?? PackageOpen; return <><span className="placeholder-icon-set"><Icon size={48} strokeWidth={1.35} /><SupportingIcon size={25} strokeWidth={1.3} /></span><Badge variant="outline">暂无实拍图</Badge></> }

export function ProductCard1({ item, view = 'grid', onPreview }: { item: Item; view?: 'grid' | 'list'; onPreview: (item: Item) => void }) {
  const location = useLocation()
  const [loaded, setLoaded] = useState(false)
  const state = { from: `${location.pathname}${location.search}`, scrollY: window.scrollY }
  return <motion.div layout whileHover={{ y: -3 }} transition={{ duration: .2 }} className={`market-product-wrap market-product-${view}`}><Card className="market-product-card"><CardContent className="market-product-content"><div className="market-product-cover"><AspectRatio ratio={4 / 3}>{item.images[0] ? <><Link to={`/items/${item.id}`} state={state} aria-label={`查看${item.title}`} className="market-image-link"><motion.img layoutId={`item-image-${item.id}`} src={imageUrl(item.images[0].url)} alt="" loading="lazy" onLoad={() => setLoaded(true)} />{!loaded && <Skeleton className="market-image-skeleton" />}</Link></> : <Link to={`/items/${item.id}`} state={state} className="market-product-placeholder" aria-label={`查看${item.title}`}><CategoryPlaceholder category={item.category} /></Link>}<Badge className={`market-mode market-mode-${item.mode}`} variant="secondary">{modeLabels[item.mode]}</Badge><Tooltip><TooltipTrigger render={<Button size="icon-sm" variant="secondary" className="market-preview-button" aria-label={`快速查看${item.title}`} onClick={() => onPreview(item)} />}><Eye size={16} /></TooltipTrigger><TooltipContent>快速查看</TooltipContent></Tooltip></AspectRatio></div><div className="market-product-info"><Tooltip><TooltipTrigger render={<Link className="market-product-title" to={`/items/${item.id}`} state={state} />}>{item.title}</TooltipTrigger><TooltipContent>{item.title}</TooltipContent></Tooltip><span className="market-product-category">{item.category}</span><div className="market-product-price-row"><strong>{item.mode === 'sale' && item.price_cents !== null ? <><small>¥</small>{priceText(item).slice(1)}</> : priceText(item)}</strong><Badge variant="secondary" className="market-status">{statusLabels[item.availability]}</Badge></div></div></CardContent><Separator /><CardFooter className="market-product-footer"><span><MapPin size={14} />{item.campus}</span><span className="market-owner"><Avatar size="sm"><AvatarFallback>{item.owner.nickname.slice(0, 1)}</AvatarFallback></Avatar><span title={item.owner.nickname}>{item.owner.nickname}</span></span>{view === 'list' && <Button nativeButton={false} render={<Link to={`/items/${item.id}`} state={state} />} variant="outline" size="sm" className="market-list-detail">查看详情</Button>}</CardFooter></Card></motion.div>
}
