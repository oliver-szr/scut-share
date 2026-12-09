import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ItemForm } from '../components/ItemForm'
import { SiteHeader } from '../components/SiteHeader'

export function ItemFormPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="page-width item-editor-page">
        <nav className="item-editor-breadcrumb" aria-label="当前位置">
          <Link to="/">校园集市</Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span>发布物品</span>
        </nav>
        <div className="item-editor-page-heading">
          <h1>发布物品</h1>
          <Link to="/activity?tab=items">我的发布</Link>
        </div>
        <ItemForm
          onCancel={() => navigate('/activity?tab=items')}
          onSuccess={item => navigate(`/items/${item.id}`, { replace: true })}
        />
      </main>
    </div>
  )
}
