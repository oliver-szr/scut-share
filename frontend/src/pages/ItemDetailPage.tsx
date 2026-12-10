import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { ArrowLeft, Clock3, Info, MapPin, Maximize2, Pencil, Tag, Trash2 } from 'lucide-react'
import { errorMessage } from '../api/client'
import { imageUrl, itemsApi, type Item } from '../api/items'
import { SimulatedPaymentDialog } from '../components/SimulatedPaymentDialog'
import { giftsApi } from '../api/gifts'
import { useAuth } from '../auth/AuthContext'
import { ItemForm } from '../components/ItemForm'
import { SiteHeader } from '../components/SiteHeader'
import { BorrowRequestForm } from '../components/BorrowRequestForm'
import { ContactButton } from '../components/ContactButton'
import { ReportButton } from '../components/ReportButton'
import { PriceReference } from '../components/PriceReference'
import { CategoryPlaceholder, modeLabels, priceText, statusLabels } from '../components/product-card-1'
import { InfoHint } from '../components/InfoHint'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../components/ui/alert-dialog'
import { AspectRatio } from '../components/ui/aspect-ratio'
import { Avatar, AvatarFallback } from '../components/ui/avatar'
import { Badge } from '../components/ui/badge'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '../components/ui/breadcrumb'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../components/ui/card'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '../components/ui/carousel'
import { Dialog, DialogContent, DialogTitle } from '../components/ui/dialog'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '../components/ui/drawer'
import { Field, FieldError, FieldLabel } from '../components/ui/field'
import { Item as UiItem, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '../components/ui/item'
import { Separator } from '../components/ui/separator'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import { Textarea } from '../components/ui/textarea'
import { Toaster } from '../components/ui/sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '../components/ui/tooltip'

type ApplicationMode = 'borrow' | 'gift'

export function ItemDetailPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const returnState = location.state as { from?: string; scrollY?: number } | null
  const { id } = useParams()
  const itemId = Number(id)
  const { state } = useAuth()
  const [item, setItem] = useState<Item | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [selectedImage, setSelectedImage] = useState(0)
  const [galleryApi, setGalleryApi] = useState<CarouselApi>()
  const [lightboxApi, setLightboxApi] = useState<CarouselApi>()
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [application, setApplication] = useState<ApplicationMode | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [applied, setApplied] = useState(false)
  const [mobile, setMobile] = useState(() => window.innerWidth <= 680)
  const submitting = useRef(false)
  useEffect(() => { const update = () => setMobile(window.innerWidth <= 680); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update) }, [])
  useEffect(() => {
    const controller = new AbortController()
    setItem(null); setError(null); setApplied(false); setEditing(false); setNote(''); setApplication(null); setPaymentOpen(false); setSelectedImage(0); setLightboxOpen(false)
    if (!Number.isInteger(itemId) || itemId < 1) { setError('物品不存在。'); return }
    itemsApi.get(itemId, controller.signal).then(setItem).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [itemId])
  useEffect(() => { if (!galleryApi) return; const update = () => setSelectedImage(galleryApi.selectedScrollSnap()); galleryApi.on('select', update); return () => { galleryApi.off('select', update) } }, [galleryApi])
  useEffect(() => { if (!lightboxApi) return; const update = () => { const index = lightboxApi.selectedScrollSnap(); setSelectedImage(index); galleryApi?.scrollTo(index) }; lightboxApi.on('select', update); return () => { lightboxApi.off('select', update) } }, [lightboxApi, galleryApi])
  const owner = state.status === 'authenticated' && state.user.id === item?.owner_id
  const available = item?.status === 'published' && item.availability === 'available'
  const backTo = returnState?.from ?? '/'
  const backLink = <Link to={backTo} state={{ restoreY: returnState?.scrollY ?? 0 }} />
  const withdraw = async () => {
    if (!item || submitting.current) return
    submitting.current = true; setBusy(true); setError(null)
    try { setItem(await itemsApi.withdraw(item.id)); setWithdrawOpen(false); toast.success('物品已下架') }
    catch (failure) { setError(errorMessage(failure)) }
    finally { submitting.current = false; setBusy(false) }
  }
  const submitGift = async () => {
    if (!item || submitting.current || applied) return
    submitting.current = true; setBusy(true); setError(null)
    try {
      const request = await giftsApi.create(item.id, note)
      setApplied(true); setApplication(null); setNote('')
      toast.success('领取申请已提交', { action: { label: '查看我的流通', onClick: () => navigate('/activity?tab=gifts&role=recipient&record=' + request.id) } })
    } catch (failure) { setError(errorMessage(failure)) }
    finally { submitting.current = false; setBusy(false) }
  }
  const openApplication = (mode: ApplicationMode) => { setError(null); setNote(''); setApplication(mode) }
  const applicationTitle = application === 'borrow' ? '申请借用' : '申请领取'
  const applicationBody = item && application && <div className="detail-application-body"><UiItem size="sm" variant="muted" className="detail-application-summary"><ItemMedia variant="image">{item.images[0] ? <img src={imageUrl(item.images[0].url)} alt="" /> : <Tag size={18} />}</ItemMedia><ItemContent><ItemTitle>{item.title}</ItemTitle><ItemDescription>{priceText(item)}</ItemDescription></ItemContent></UiItem>{application === 'borrow' ? <BorrowRequestForm itemId={item.id} onCancel={() => setApplication(null)} onSuccess={() => { setApplied(true); setApplication(null); toast.success('借用申请已提交', { action: { label: '查看我的流通', onClick: () => navigate('/activity?tab=borrows') } }) }} /> : <form className="detail-application-form" onSubmit={event => { event.preventDefault(); void submitGift() }}><Field><FieldLabel htmlFor="detail-application-note">领取备注（选填）</FieldLabel><Textarea id="detail-application-note" maxLength={300} value={note} disabled={busy} onChange={event => setNote(event.target.value)} /><span className="detail-character-count">{note.length}/300</span></Field>{error && <FieldError>{error}</FieldError>}<div className="detail-dialog-note"><InfoHint text="双方线下协商交接。" /></div><div className="detail-dialog-actions"><Button type="button" variant="outline" disabled={busy} onClick={() => setApplication(null)}>取消</Button><Button type="submit" disabled={busy}>{busy && <Spinner />}提交申请</Button></div></form>}</div>
  const images = item?.images.slice(0, 3) ?? []
  return <div className="min-h-screen"><SiteHeader /><main className="page-width detail-page detail-v2"><div className="detail-breadcrumb-row"><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={backLink}>校园集市</BreadcrumbLink></BreadcrumbItem>{item && <><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link to={`/?category=${encodeURIComponent(item.category)}`} />}>{item.category}</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{item.title}</BreadcrumbPage></BreadcrumbItem></>}</BreadcrumbList></Breadcrumb><Button nativeButton={false} render={backLink} variant="ghost" size="sm"><ArrowLeft size={16} />返回发现</Button></div>
    {error && !item && <Alert variant="destructive"><Info /><AlertTitle>无法加载物品</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    {!item && !error && <div className="detail-loading" role="status" aria-label="正在加载物品"><Skeleton className="aspect-[4/3] rounded-xl" /><div><Skeleton className="h-7 w-3/4" /><Skeleton className="mt-5 h-8 w-1/3" /><Skeleton className="mt-8 h-24 w-full" /></div></div>}
    {item && (editing ? <section className="auth-panel item-editor"><h1>编辑物品</h1><ItemForm initial={item} onSuccess={updated => { setItem(updated); setEditing(false); toast.success('物品已更新') }} /></section> : <>
      <article className="item-detail detail-v2-layout"><div className="detail-media-column"><Card className="detail-gallery-card"><CardContent>{images.length ? <div className="detail-gallery-stage"><Carousel key={item.id} setApi={setGalleryApi} opts={{ startIndex: selectedImage }}><CarouselContent>{images.map((image, index) => <CarouselItem key={image.id}><AspectRatio ratio={4 / 3}><motion.img layoutId={index === 0 ? `item-image-${item.id}` : undefined} src={imageUrl(image.url)} alt={item.title} /></AspectRatio></CarouselItem>)}</CarouselContent>{images.length > 1 && <><CarouselPrevious className="detail-gallery-prev" /><CarouselNext className="detail-gallery-next" /></>}</Carousel><Tooltip><TooltipTrigger render={<Button size="icon-sm" variant="secondary" className="detail-expand" onClick={() => { setLightboxOpen(true); requestAnimationFrame(() => lightboxApi?.scrollTo(selectedImage)) }} aria-label="查看大图" />}><Maximize2 size={17} /></TooltipTrigger><TooltipContent>查看大图</TooltipContent></Tooltip></div> : <AspectRatio ratio={4 / 3} className="detail-image-placeholder"><CategoryPlaceholder category={item.category} /></AspectRatio>}{images.length > 1 && <div className="detail-thumbnails">{images.map((image, index) => <Button key={image.id} variant="ghost" className={selectedImage === index ? 'is-active' : ''} onClick={() => { galleryApi?.scrollTo(index); setSelectedImage(index) }} aria-label={`查看第 ${index + 1} 张图片`}><img src={imageUrl(image.url)} alt="" /></Button>)}</div>}</CardContent></Card></div>
        <Card className="detail-info-card"><CardHeader><div className="detail-badge-row"><Badge>{modeLabels[item.mode]}</Badge><Badge variant="secondary">{item.status === 'withdrawn' ? '已下架' : statusLabels[item.availability]}</Badge></div><CardTitle><h1>{item.title}</h1></CardTitle></CardHeader><CardContent><strong className="detail-v2-price">{item.mode === 'sale' ? <><small>¥</small>{priceText(item).slice(1)}</> : priceText(item)}</strong><div className="detail-meta"><span><MapPin size={17} />{item.campus}</span><span><Tag size={17} />{item.category}</span><span><Clock3 size={17} />{new Date(item.created_at).toLocaleDateString('zh-CN')} 发布</span></div><Separator /><section className="detail-description-inline"><h2>物品描述</h2><p>{item.description}</p>{item.interest_tags.length > 0 && <div className="detail-interest-tags">{item.interest_tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>}</section><div className="detail-publisher"><Avatar><AvatarFallback>{item.owner.nickname.slice(0, 1)}</AvatarFallback></Avatar><div><small>发布者</small><strong>{item.owner.nickname}</strong></div></div></CardContent><CardFooter className="detail-action-footer">{error && <Alert variant="destructive"><Info /><AlertDescription>{error}</AlertDescription></Alert>}{owner ? <div className="detail-action-buttons"><Button variant="outline" onClick={() => setEditing(true)}><Pencil size={17} />编辑物品</Button>{available && <Button variant="outline" onClick={() => setWithdrawOpen(true)}><Trash2 size={17} />下架物品</Button>}</div> : available && !applied ? state.status === 'authenticated' ? <div className="detail-action-buttons">{item.mode === 'gift' && <ContactButton context="gift" id={item.id} label="立即沟通" />}<Button onClick={() => item.mode === 'sale' ? setPaymentOpen(true) : openApplication(item.mode)}>{item.mode === 'sale' ? '付款' : item.mode === 'borrow' ? '申请借用' : '申请领取'}</Button>{item.mode === 'sale' && <ContactButton context="item" id={item.id} label="联系卖家" />}</div> : state.status === 'anonymous' ? <Button nativeButton={false} render={<Link to="/login" state={{ from: location.pathname + location.search }} />} className="detail-login-action">登录后{item.mode === 'sale' ? '付款' : item.mode === 'borrow' ? '申请借用' : '申请领取'}</Button> : null : applied ? <Alert><Info /><AlertDescription>申请已提交，可到“我的流通”查看处理进度。</AlertDescription></Alert> : <Alert><Info /><AlertDescription>{item.status === 'withdrawn' ? '该物品已下架。' : `${statusLabels[item.availability]}，当前不可申请。`}</AlertDescription></Alert>}{available && item.mode === 'sale' && !owner && <p className="detail-action-hint"><InfoHint text="付款为模拟流程，双方自行协商交接。" /></p>}</CardFooter></Card>
      </article><div className="detail-lower">{item.mode === 'borrow' && item.borrow_note && <Card className="detail-borrow-card"><CardHeader><CardTitle>借用说明</CardTitle></CardHeader><CardContent><p>{item.borrow_note}</p></CardContent></Card>}{item.mode === 'sale' && item.status === 'published' && <PriceReference itemId={item.id} currentPriceCents={item.price_cents} />}{state.status === 'authenticated' && <div className="detail-report"><ReportButton key={item.id} target="item" id={item.id} subject={item.title} /></div>}</div>
    </>)}
  </main>
  <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}><DialogContent className="detail-lightbox"><DialogTitle>{item?.title ?? '查看图片'}</DialogTitle>{images.length > 0 && <><Carousel key={`${item?.id}-${lightboxOpen}`} setApi={setLightboxApi} opts={{ startIndex: selectedImage }}><CarouselContent>{images.map(image => <CarouselItem key={image.id}><img src={imageUrl(image.url)} alt={item?.title ?? ''} /></CarouselItem>)}</CarouselContent>{images.length > 1 && <><CarouselPrevious className="detail-lightbox-prev" /><CarouselNext className="detail-lightbox-next" /></>}</Carousel><p className="detail-lightbox-count">{selectedImage + 1} / {images.length}</p></>}</DialogContent></Dialog>
  {mobile ? <Drawer open={application !== null} onOpenChange={open => { if (!open) setApplication(null) }}><DrawerContent className="detail-application-drawer"><DrawerHeader><DrawerTitle>{applicationTitle}</DrawerTitle></DrawerHeader>{applicationBody}</DrawerContent></Drawer> : <Dialog open={application !== null} onOpenChange={open => { if (!open) setApplication(null) }}><DialogContent className="detail-application-dialog"><DialogTitle>{applicationTitle}</DialogTitle>{applicationBody}</DialogContent></Dialog>}
  {paymentOpen && item?.price_cents != null && <SimulatedPaymentDialog itemId={item.id} title={item.title} priceCents={item.price_cents} onAbort={() => setPaymentOpen(false)} onPaid={trade => {
    setPaymentOpen(false)
    navigate('/activity?tab=trades&role=buyer&record=' + trade.id, { state: { paymentComplete: true } })
  }} />}
  <AlertDialog open={withdrawOpen} onOpenChange={setWithdrawOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>下架物品</AlertDialogTitle><AlertDialogDescription>确定下架“{item?.title}”吗？下架后其他用户将无法申请。</AlertDialogDescription></AlertDialogHeader>{error && <FieldError>{error}</FieldError>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>取消</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void withdraw() }}>{busy && <Spinner />}确认下架</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  <Toaster position="top-right" richColors />
  </div>
}
