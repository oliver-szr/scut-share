import { BookOpen, Dumbbell, Gamepad2, House, Laptop, LayoutGrid, RotateCcw, Shapes } from 'lucide-react'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CATEGORIES } from '@/api/items'

const icons = { '教材资料': BookOpen, '数码配件': Laptop, '生活用品': House, '运动户外': Dumbbell, '兴趣娱乐': Gamepad2, '其他': Shapes }

export function ProductCategory1({ value, hasFilters, onChange, onReset }: { value: string; hasFilters: boolean; onChange: (category: string) => void; onReset: () => void }) {
  return <Card className="market-categories"><CardHeader><CardTitle>物品分类</CardTitle></CardHeader><CardContent><ToggleGroup value={[value]} onValueChange={next => onChange(next[0] ?? 'all')} orientation="vertical" className="category-toggle-group"><Highlight controlledItems value={value} className="category-highlight"><HighlightItem value="all"><ToggleGroupItem value="all"><LayoutGrid size={18} />全部物品</ToggleGroupItem></HighlightItem>{CATEGORIES.map(category => { const Icon = icons[category]; return <HighlightItem key={category} value={category}><ToggleGroupItem value={category}><Icon size={18} />{category}</ToggleGroupItem></HighlightItem> })}</Highlight></ToggleGroup></CardContent><AutoHeight deps={[hasFilters]}>{hasFilters && <><Separator /><CardFooter><Button variant="outline" onClick={onReset}><RotateCcw size={16} />清除筛选</Button></CardFooter></>}</AutoHeight></Card>
}
