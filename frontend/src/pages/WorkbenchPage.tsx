import { useSearchParams } from 'react-router-dom'
import { MyTradesPage } from './MyTradesPage'
import { MyBorrowsPage } from './MyBorrowsPage'
import { MyGiftsPage } from './MyGiftsPage'
import { MyItemsPage } from './MyItemsPage'
import { SiteHeader } from '../components/SiteHeader'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import { InfoHint } from '../components/InfoHint'

const sections = [
  { id: 'trades', title: '二手交易', view: MyTradesPage },
  { id: 'borrows', title: '免费借还', view: MyBorrowsPage },
  { id: 'gifts', title: '免费转赠', view: MyGiftsPage },
  { id: 'items', title: '我的发布', view: MyItemsPage },
] as const

export function WorkbenchPage() {
  const [params, setParams] = useSearchParams()
  const active = sections.find(section => section.id === params.get('tab')) ?? sections[0]
  const View = active.view
  return <div className="workbench-shell"><SiteHeader /><div className="page-width workbench-intro"><div><h1>我的流通</h1><p>查看申请、交接和发布记录。</p></div><InfoHint text="每项业务的状态以服务端记录为准，交接和交易确认由参与双方分别完成。" /></div>
    <Tabs value={active.id} onValueChange={value => setParams({ tab: value })} className="page-width workbench-tabs"><TabsList>{sections.map(section => <TabsTrigger key={section.id} value={section.id}>{section.title}</TabsTrigger>)}</TabsList></Tabs>
    <div className="workbench-content" key={active.id}><View /></div>
  </div>
}
