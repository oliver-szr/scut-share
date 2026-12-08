import { AnimatePresence, motion } from 'motion/react'
import { LayoutGrid, List, MapPin, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CAMPUSES } from '@/api/items'

export type ViewMode = 'grid' | 'list'
export function CategoryFilter1({ title, count, campus, tags, view, onCampusChange, onRemove, onViewChange }: { title: string; count: number; campus: string; tags: { key: string; label: string }[]; view: ViewMode; onCampusChange: (campus: string) => void; onRemove: (key: string) => void; onViewChange: (mode: ViewMode) => void }) {
  return <><div className="market-filter-bar"><div className="market-result-heading"><h2>{title}</h2><Badge variant="secondary">{count} 件</Badge></div><div className="market-filter-actions"><Select value={campus} onValueChange={value => onCampusChange(value ?? 'all')}><SelectTrigger aria-label="选择校区"><MapPin size={16} /><SelectValue>{campus === 'all' ? '全部校区' : campus}</SelectValue></SelectTrigger><SelectContent><SelectItem value="all">全部校区</SelectItem>{CAMPUSES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><ToggleGroup value={[view]} onValueChange={next => { if (next[0] === 'grid' || next[0] === 'list') onViewChange(next[0]) }} className="view-switch" spacing={0}><Tooltip><TooltipTrigger render={<ToggleGroupItem value="grid" aria-label="网格视图" />}><LayoutGrid size={17} /></TooltipTrigger><TooltipContent>网格视图</TooltipContent></Tooltip><Tooltip><TooltipTrigger render={<ToggleGroupItem value="list" aria-label="列表视图" />}><List size={17} /></TooltipTrigger><TooltipContent>列表视图</TooltipContent></Tooltip></ToggleGroup></div></div><motion.div layout className="market-active-filters"><AnimatePresence initial={false}>{tags.map(tag => <motion.div key={tag.key} layout initial={{ opacity: 0, scale: .92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .92 }}><Badge variant="secondary">{tag.label}<Button size="icon-xs" variant="ghost" aria-label={`移除${tag.label}筛选`} onClick={() => onRemove(tag.key)}><X size={13} /></Button></Badge></motion.div>)}</AnimatePresence></motion.div></>
}
