import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Info, PackageSearch, RotateCcw } from 'lucide-react'
import { apiClient, errorMessage } from '../api/client'
import { imageUrl, itemsApi, type Campus } from '../api/items'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Switch } from './ui/switch'
import { Label } from './ui/label'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty'
import { Item as UiItem, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from './ui/item'
import { Skeleton } from './ui/skeleton'
import { InfoHint } from './InfoHint'

interface Reference {
  items: { id: number; title: string; campus: Campus; price_cents: number }[]
  sample_count: number; min_price_cents: number | null; max_price_cents: number | null
}
const money = (cents: number) => { const amount = cents / 100; return `¥${amount % 1 ? amount.toFixed(2) : amount.toFixed(0)}` }

export function PriceReference({ itemId, currentPriceCents }: { itemId: number; currentPriceCents?: number | null }) {
  const [sameCampus, setSameCampus] = useState(false)
  const [data, setData] = useState<Reference | null>(null)
  const [images, setImages] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => { setData(null); setImages({}) }, [itemId])
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(null)
    apiClient.get(`/items/${itemId}/price-reference?same_campus=${sameCampus}`, controller.signal)
      .then(result => {
        if (typeof result !== 'object' || result === null || !('items' in result) || !Array.isArray(result.items) || !('sample_count' in result)) throw new Error('Invalid price reference')
        if (!controller.signal.aborted) setData(result as Reference)
      }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [itemId, sameCampus, revision])
  useEffect(() => {
    if (!data?.items.length) return
    const controller = new AbortController()
    Promise.allSettled(data.items.map(row => itemsApi.get(row.id, controller.signal))).then(results => {
      if (controller.signal.aborted) return
      const next: Record<number, string> = {}
      results.forEach((result, index) => { if (result.status === 'fulfilled' && result.value.images[0]) next[data.items[index].id] = imageUrl(result.value.images[0].url) })
      setImages(next)
    })
    return () => controller.abort()
  }, [data])
  const enough = data && data.sample_count >= 3 && data.min_price_cents !== null && data.max_price_cents !== null
  const rangeMin = enough ? Math.min(data.min_price_cents!, currentPriceCents ?? data.min_price_cents!) : 0
  const rangeMax = enough ? Math.max(data.max_price_cents!, currentPriceCents ?? data.max_price_cents!) : 0
  const lowPos = enough && rangeMax > rangeMin ? (data.min_price_cents! - rangeMin) / (rangeMax - rangeMin) * 100 : 0
  const highPos = enough && rangeMax > rangeMin ? (data.max_price_cents! - rangeMin) / (rangeMax - rangeMin) * 100 : 100
  const marker = enough && rangeMax > rangeMin && currentPriceCents != null ? (currentPriceCents - rangeMin) / (rangeMax - rangeMin) * 100 : null
  return <Card className="detail-price-reference"><CardHeader className="price-reference-header"><CardTitle>挂牌价格参考</CardTitle><div className="price-reference-filter"><Switch id={`same-campus-${itemId}`} checked={sameCampus} onCheckedChange={setSameCampus} /><Label htmlFor={`same-campus-${itemId}`}>仅看同校区</Label></div></CardHeader><CardContent>
    {loading && !data && <div className="price-reference-skeleton"><Skeleton className="h-6 w-2/5" /><Skeleton className="h-3 w-full" /><Skeleton className="h-14 w-full" /></div>}
    {error && <Alert variant="destructive"><Info /><AlertTitle>参考信息加载失败</AlertTitle><AlertDescription>{error}<Button variant="ghost" size="sm" onClick={() => setRevision(value => value + 1)}><RotateCcw size={14} />重试</Button></AlertDescription></Alert>}
    {data && !error && <motion.div key={`${sameCampus}-${revision}`} layout initial={{ opacity: .7 }} animate={{ opacity: 1 }} className={loading ? 'price-reference-loading' : ''}>
      {enough ? <div className="price-reference-summary"><strong>{data.min_price_cents === data.max_price_cents ? money(data.min_price_cents!) : `${money(data.min_price_cents!)} – ${money(data.max_price_cents!)}`}</strong><span>{data.sample_count} 件相关在售物品</span>{data.min_price_cents !== data.max_price_cents && <div className="price-range"><div className="price-range-track" style={{ left: `${lowPos}%`, width: `${highPos - lowPos}%` }} /><span className="price-range-start" style={{ left: `${lowPos}%` }}>{money(data.min_price_cents!)}</span><span className="price-range-end" style={{ left: `${highPos}%` }}>{money(data.max_price_cents!)}</span>{marker !== null && <span className="price-range-marker" style={{ left: `${marker}%` }}><i />当前挂牌价</span>}</div>}</div> : data.items.length ? <Alert><Info /><AlertTitle>参考数据不足</AlertTitle><AlertDescription>当前仅有 {data.sample_count} 件相关在售物品。</AlertDescription></Alert> : <Empty className="price-reference-empty"><EmptyHeader><EmptyMedia variant="icon"><PackageSearch /></EmptyMedia><EmptyTitle>暂无相关在售物品</EmptyTitle><EmptyDescription>可稍后再查看挂牌价格参考。</EmptyDescription></EmptyHeader></Empty>}
      {!!data.items.length && <ItemGroup className="price-reference-items">{data.items.map(row => <UiItem key={row.id} size="sm" variant="outline" render={<Link to={`/items/${row.id}`} />}><ItemMedia variant="image">{images[row.id] ? <img src={images[row.id]} alt="" /> : <PackageSearch size={20} />}</ItemMedia><ItemContent><ItemTitle>{row.title}</ItemTitle><ItemDescription>{row.campus}</ItemDescription></ItemContent><ItemActions><strong>{money(row.price_cents)}</strong></ItemActions></UiItem>)}</ItemGroup>}
    </motion.div>}
    <p className="price-reference-disclaimer">仅供挂牌价格参考，不代表成交价；未核验品牌、型号及成色。<InfoHint text="依据同类别、标题字词相关的其他在售物品统计。" /></p>
  </CardContent></Card>
}
