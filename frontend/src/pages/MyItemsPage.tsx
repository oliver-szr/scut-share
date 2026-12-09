import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MoreHorizontal, PackageOpen, Pencil, Plus } from 'lucide-react'
import { motion } from 'motion/react'
import { errorMessage } from '../api/client'
import { itemsApi } from '../api/items'
import type { Item } from '../api/items'
import { ItemForm } from '../components/ItemForm'
import { ItemQuickPreview } from '../components/ItemQuickPreview'
import { ProductCard1 } from '../components/product-card-1'
import { SiteHeader } from '../components/SiteHeader'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu'
import { Skeleton } from '../components/ui/skeleton'
import { Spinner } from '../components/ui/spinner'
import type { ActivityViewProps } from './WorkbenchPage'

export function MyItemsPage({ embedded = false, refreshToken = 0 }: ActivityViewProps) {
  const [items, setItems] = useState<Item[]>([])
  const [preview, setPreview] = useState<Item | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [withdrawTarget, setWithdrawTarget] = useState<Item | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [withdrawing, setWithdrawing] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setBusy(true)
    setError(null)
    itemsApi.mine(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setItems(result.items)
      })
      .catch(failure => {
        if (!controller.signal.aborted) setError(errorMessage(failure))
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false)
      })
    return () => controller.abort()
  }, [refreshToken])

  const updateItem = (updated: Item) => {
    setItems(current => current.map(item => item.id === updated.id ? updated : item))
    setEditingId(null)
  }

  const withdraw = async () => {
    if (!withdrawTarget || withdrawing) return
    setWithdrawing(true)
    setError(null)
    try {
      const updated = await itemsApi.withdraw(withdrawTarget.id)
      setItems(current => current.map(item => item.id === updated.id ? updated : item))
      setWithdrawTarget(null)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setWithdrawing(false)
    }
  }

  const editingItem = items.find(item => item.id === editingId)
  const content = (
    <main className={embedded ? 'activity-panel' : 'page-width activity-page'}>
      {!embedded && (
        <div className="activity-heading">
          <div><h1>我的发布</h1><p>管理已发布和下架的物品。</p></div>
          <Button nativeButton={false} render={<Link to="/items/new" />}><Plus size={16} />发布物品</Button>
        </div>
      )}
      {embedded && (
        <div className="activity-section-actions">
          <span>{items.length} 件物品</span>
          <Button nativeButton={false} render={<Link to="/items/new" />} variant="outline" size="sm"><Plus size={15} />发布物品</Button>
        </div>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertTitle>物品加载失败</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {busy && <div className="my-items-grid">{Array.from({ length: 3 }, (_, index) => <Skeleton className="h-[360px] w-full rounded-none" key={index} />)}</div>}

      {!busy && !error && editingItem && (
        <section className="my-item-editor">
          <div className="my-item-editor-heading">
            <div><span>编辑物品</span><h2>{editingItem.title}</h2></div>
            <button type="button" className="text-button" onClick={() => setEditingId(null)}>返回列表</button>
          </div>
          <ItemForm initial={editingItem} onSuccess={updateItem} onCancel={() => setEditingId(null)} />
        </section>
      )}

      {!busy && !error && !editingItem && (
        items.length ? (
          <div className="my-items-grid">
            {items.map(item => (
              <motion.article layout className="my-item-card" key={item.id} aria-label={`我的发布 ${item.id}`}>
                <ProductCard1 item={item} onPreview={setPreview} />
                <div className="my-item-management">
                  <Badge variant="outline" data-status={item.status}>{item.status === 'published' ? '已发布' : '已下架'}</Badge>
                  <div>
                    <Button variant="outline" size="sm" onClick={() => setPreview(item)}>查看详情</Button>
                    <Button variant="outline" size="sm" onClick={() => setEditingId(item.id)}>
                      <Pencil size={14} />编辑
                    </Button>
                    {item.status === 'published' && (
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="更多操作" />}>
                          <MoreHorizontal size={15} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setWithdrawTarget(item)}>下架</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        ) : (
          <Empty className="activity-empty">
            <EmptyHeader>
              <EmptyMedia variant="icon"><PackageOpen /></EmptyMedia>
              <EmptyTitle>还没有发布物品</EmptyTitle>
              <EmptyDescription>发布第一件闲置或可借用物品。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Button nativeButton={false} render={<Link to="/items/new" />}>发布物品</Button></EmptyContent>
          </Empty>
        )
      )}
    </main>
  )

  return (
    <>
      {embedded ? content : <div className="min-h-screen"><SiteHeader />{content}</div>}
      <ItemQuickPreview item={preview} onClose={() => setPreview(null)} />
      <AlertDialog open={Boolean(withdrawTarget)} onOpenChange={open => { if (!open) setWithdrawTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>下架这件物品？</AlertDialogTitle>
            <AlertDialogDescription>“{withdrawTarget?.title}”下架后仍会保留在列表中，并可继续编辑。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={withdrawing}>取消</AlertDialogCancel>
            <AlertDialogAction disabled={withdrawing} onClick={event => { event.preventDefault(); void withdraw() }}>
              {withdrawing && <Spinner />}确认下架
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
