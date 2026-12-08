import type { ReactNode } from 'react'
import { SiteHeader } from './SiteHeader'
import { InfoHint } from './InfoHint'

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="page-width auth-shell">
        <aside className="auth-story" aria-label="平台业务">
          <h2>华园易享</h2>
          <p>二手出售 · 免费借还 · 免费转赠</p>
        </aside>
        <section className="auth-panel" aria-labelledby="auth-title">
          <p className="eyebrow">SCUT SHARE · 华园易享</p>
          <h1 id="auth-title">{title}</h1><p className="auth-subtitle">{subtitle}</p>
          {children}
          <InfoHint text="学号由用户自行填写，仅作为登录账号，不代表通过学校官方身份认证。" />
        </section>
      </main>
    </div>
  )
}
