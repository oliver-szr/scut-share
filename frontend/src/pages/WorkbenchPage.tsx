import { useState } from 'react'
import type { ComponentType } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Gift, Package, RefreshCw, Repeat2, ShoppingBag } from 'lucide-react'
import { MyBorrowsPage } from './MyBorrowsPage'
import { MyGiftsPage } from './MyGiftsPage'
import { MyItemsPage } from './MyItemsPage'
import { MyTradesPage } from './MyTradesPage'
import { SiteHeader } from '../components/SiteHeader'
import { Button } from '../components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'

export interface ActivityViewProps {
  embedded?: boolean
  refreshToken?: number
}

const sections = [
  { id: 'trades', title: '二手交易', view: MyTradesPage, icon: ShoppingBag },
  { id: 'borrows', title: '免费借还', view: MyBorrowsPage, icon: Repeat2 },
  { id: 'gifts', title: '免费转赠', view: MyGiftsPage, icon: Gift },
  { id: 'items', title: '我的发布', view: MyItemsPage, icon: Package },
] as const satisfies readonly {
  id: string
  title: string
  view: ComponentType<ActivityViewProps>
  icon: typeof ShoppingBag
}[]

export function WorkbenchPage() {
  const [params, setParams] = useSearchParams()
  const [refreshToken, setRefreshToken] = useState(0)
  const active = sections.find(section => section.id === params.get('tab')) ?? sections[0]
  const View = active.view

  const selectSection = (value: string) => {
    const next = new URLSearchParams(params)
    next.set('tab', value)
    next.delete('page')
    setParams(next)
  }

  return (
    <div className="workbench-shell">
      <SiteHeader />
      <main className="page-width activity-page">
        <div className="activity-heading">
          <div>
            <h1>我的流通</h1>
            <p>查看物品申请、线下交接和发布记录。</p>
          </div>
          <Button type="button" variant="ghost" onClick={() => setRefreshToken(value => value + 1)}>
            <RefreshCw size={16} />
            刷新
          </Button>
        </div>

        <Tabs value={active.id} onValueChange={selectSection} className="activity-tabs">
          <TabsList aria-label="业务类型">
            {sections.map(({ id, title, icon: Icon }) => (
              <TabsTrigger key={id} value={id}>
                <Icon size={17} />
                {title}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="activity-content" key={active.id}>
          <View embedded refreshToken={refreshToken} />
        </div>
      </main>
    </div>
  )
}
