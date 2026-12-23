import { useState } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Calendar, ExternalLink, FileText, Frame, House, Images, LogOut, Mail, Menu, Newspaper, Package, Palette, Settings, Users, X } from 'lucide-react'
import { Confirm } from '@/components/admin/Confirm'
import { Waiting } from '@/components/admin/ui'
import { Toaster } from '@/components/ui/toaster'
import { useAuth } from '@/hooks/useAuth'
import { useBadges } from '@/hooks/useBadges'
import { cn } from '@/lib/utils'

const groups = [
  [
    { to: '/admin', icon: House, label: 'Accueil' },
    { to: '/admin/messages', icon: Mail, label: 'Messages', badge: 'messages' as const },
    { to: '/admin/commandes', icon: Package, label: 'Commandes', badge: 'orders' as const },
  ],
  [
    { to: '/admin/artistes', icon: Users, label: 'Artistes' },
    { to: '/admin/oeuvres', icon: Palette, label: 'Œuvres', also: '/admin/editions' },
    { to: '/admin/evenements', icon: Calendar, label: 'Événements' },
    { to: '/admin/actualites', icon: Newspaper, label: 'Actualités' },
  ],
  [
    { to: '/admin/medias', icon: Images, label: 'Images' },
    { to: '/admin/pages', icon: FileText, label: 'Pages' },
    { to: '/admin/labomaton', icon: Frame, label: 'Labomaton', also: '/admin/waitlist' },
    { to: '/admin/reglages', icon: Settings, label: 'Réglages' },
  ],
]
type Entry = { to: string; also?: string }

const item = 'flex w-full items-center gap-3 rounded-md px-3 h-11 md:h-9 text-sm transition-colors'

export function AdminLayout() {
  const { user, loading, logout, isAuthenticated } = useAuth()
  const { pathname } = useLocation()
  const badges = useBadges(isAuthenticated)
  const [open, setOpen] = useState(false)

  if (loading) return <Waiting />
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />

  const inside = (path: string) => pathname === path || (path !== '/admin' && pathname.startsWith(`${path}/`))
  const active = ({ to, also }: Entry) => inside(to) || (!!also && inside(also))

  const menu = (
    <>
      <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-5" aria-label="Administration">
        {groups.map((links, i) => (
          <div key={i} className="space-y-0.5">
            {links.map((link) => {
              const count = 'badge' in link && link.badge ? badges[link.badge] : 0
              return (
                <Link
                  key={link.to} to={link.to} aria-current={active(link) ? 'page' : undefined} onClick={() => setOpen(false)}
                  className={cn(item, active(link) ? 'bg-foreground/[0.07] font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04]')}
                >
                  <link.icon className="h-4 w-4" strokeWidth={1.75} />
                  {link.label}
                  {count > 0 && <span className="ml-auto min-w-5 rounded-full bg-foreground px-1.5 text-center text-xs leading-5 text-background tabular-nums">{count}</span>}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="px-3 py-3 space-y-0.5 text-muted-foreground">
        <a href="/" target="_blank" rel="noopener noreferrer" className={cn(item, 'hover:text-foreground')}><ExternalLink className="h-4 w-4" strokeWidth={1.75} />Voir le site</a>
        <button type="button" onClick={logout} title={user?.email} className={cn(item, 'hover:text-foreground')}><LogOut className="h-4 w-4" strokeWidth={1.75} />Déconnexion</button>
      </div>
    </>
  )
  const brand = (
    <Link to="/admin" className="flex items-center gap-3 font-serif" onClick={() => setOpen(false)}>
      <img src="/logo-mark.png" alt="" className="h-8 w-8" />Galerie Cheloudiakoff
    </Link>
  )

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex w-56 shrink-0 sticky top-0 h-screen flex-col bg-muted/50">
        <div className="px-5 pt-6 pb-4 text-sm">{brand}</div>
        {menu}
      </aside>

      <div className={cn('md:hidden sticky top-0 z-40 bg-background', open && 'fixed inset-0 flex flex-col')}>
        <div className="flex h-14 shrink-0 items-center justify-between border-b pl-5 pr-2">
          {brand}
          <button type="button" aria-expanded={open} aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'} onClick={() => setOpen(!open)} className="flex h-11 w-11 items-center justify-center">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && menu}
      </div>

      <main className="flex-1 min-w-0 px-5 md:px-10 py-6 md:py-8">
        <div className="max-w-5xl"><Outlet /></div>
      </main>
      <Toaster />
      <Confirm />
    </div>
  )
}
