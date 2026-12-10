import { ArrowUpRight, CheckCircle2 } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const entries = [
  { mode: 'sale', title: '二手出售', action: '逛二手', image: '/home/camera.jpg', className: 'showcase-sale' },
  { mode: 'borrow', title: '免费借还', action: '找物品', image: '/home/borrow.jpg', className: 'showcase-borrow' },
  { mode: 'gift', title: '免费转赠', action: '免费领取', image: '/home/gift.jpg', className: 'showcase-gift' },
] as const

export function StorefrontHero1({ activeMode, onModeChange }: { activeMode: string; onModeChange: (mode: string) => void }) {
  return <section className="market-showcase" aria-label="流通方式" data-guide="modes">
    {entries.map((entry, index) => <motion.div key={entry.mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .24, delay: index * .04 }} whileHover="hover" whileTap={{ scale: .99 }}>
      <Card className={`market-showcase-card ${entry.className} ${activeMode === entry.mode ? 'is-active' : ''}`}>
        <CardContent className="showcase-content"><motion.img src={entry.image} alt="" className="market-showcase-photo" variants={{ hover: { scale: 1.03, x: 4, y: -3 } }} transition={{ duration: .24 }} /><div className="showcase-copy"><CardTitle>{entry.title}</CardTitle><Button nativeButton={false} render={<span />} variant="secondary" className="showcase-action">{entry.action}<ArrowUpRight size={16} /></Button></div>{activeMode === entry.mode && <CheckCircle2 className="showcase-selected" size={20} />}</CardContent>
        <Link className="showcase-hit-area" to={activeMode === entry.mode ? '/' : `/?mode=${entry.mode}`} onClick={event => { event.preventDefault(); onModeChange(activeMode === entry.mode ? 'all' : entry.mode) }} aria-label={`${entry.action}${activeMode === entry.mode ? '，再次点击查看全部' : ''}`} />
      </Card>
    </motion.div>)}
  </section>
}
