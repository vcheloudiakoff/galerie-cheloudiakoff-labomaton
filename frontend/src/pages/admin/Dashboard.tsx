import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { adminApi } from '@/api/client'
import { notifyError } from '@/components/ui/toaster'

const cards = [
  { title: 'Artistes', href: '/admin/artistes', load: () => adminApi.listArtists() },
  { title: 'Œuvres', href: '/admin/oeuvres', load: () => adminApi.listArtworks() },
  { title: 'Éditions', href: '/admin/editions', load: () => adminApi.listEditions() },
  { title: 'Événements', href: '/admin/evenements', load: () => adminApi.listEvents() },
  { title: 'Actualités', href: '/admin/actualites', load: () => adminApi.listPosts() },
  {
    title: 'Nouveaux messages',
    href: '/admin/messages',
    load: async () => (await adminApi.listMessages()).filter((m) => m.status === 'new'),
  },
  {
    title: 'Commandes à confirmer',
    href: '/admin/commandes',
    load: async () => (await adminApi.listLabOrders()).filter((o) => o.status === 'new'),
  },
  { title: "Liste d'attente", href: '/admin/waitlist', load: () => adminApi.listWaitlist() },
]

export function Dashboard() {
  const [counts, setCounts] = useState<number[]>()

  useEffect(() => {
    Promise.all(cards.map((card) => card.load()))
      .then((lists) => setCounts(lists.map((list) => list.length)))
      .catch(notifyError)
  }, [])

  return (
    <>
      <Helmet>
        <title>Tableau de bord - Admin</title>
      </Helmet>
      <h1 className="text-2xl font-semibold mb-6">Tableau de bord</h1>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card, i) => (
          <Link key={card.href} to={card.href} className="border rounded-md p-4 hover:bg-accent transition-colors">
            <span className="block text-2xl tabular-nums">{counts ? counts[i] : '–'}</span>
            <span className="text-sm text-muted-foreground">{card.title}</span>
          </Link>
        ))}
      </div>
    </>
  )
}
