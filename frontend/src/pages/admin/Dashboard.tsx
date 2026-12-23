import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Mail, Package, Plus, TriangleAlert } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Failed, PageHead, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { useLoad } from '@/hooks/useLoad'
import { artistWarning, workWarning } from '@/lib/adminChecks'
import { euros, orderNumber } from '@/lib/lab'
import { eventPeriod, formatDate, formatDateRange } from '@/lib/utils'

async function load() {
  const [messages, orders, artists, artworks, editions, events] = await Promise.all([
    adminApi.listMessages(), adminApi.listLabOrders(), adminApi.listArtists(), adminApi.listArtworks(), adminApi.listEditions(), adminApi.listEvents(),
  ])
  const works = [...artworks, ...editions]
  const online = <T extends { published: boolean }>(list: T[], warning: (item: T) => string | undefined) =>
    list.filter((item) => item.published && warning(item)).length
  return {
    messages: messages.filter((m) => m.status === 'new'),
    orders: orders.filter((o) => o.status === 'new'),
    event: events.find((e) => e.published && eventPeriod(e) === 'current') ?? events.filter((e) => e.published && eventPeriod(e) === 'upcoming').at(-1),
    checks: [
      { count: online(artists, (a) => artistWarning(a, works)), one: 'artiste sans œuvre en ligne', many: 'artistes sans œuvre en ligne', to: '/admin/artistes' },
      { count: online(artworks, (w) => workWarning(w, artists)), one: 'œuvre incomplète ou invisible', many: 'œuvres incomplètes ou invisibles', to: '/admin/oeuvres' },
      { count: online(editions, (e) => workWarning(e, artists)), one: 'édition incomplète ou invisible', many: 'éditions incomplètes ou invisibles', to: '/admin/editions' },
    ].filter((check) => check.count),
  }
}

function Row({ to, icon, title, detail }: { to: string; icon: ReactNode; title: string; detail?: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-4 px-2 py-3.5 hover:bg-muted/50 [&>svg]:h-5 [&>svg]:w-5 [&>svg]:shrink-0">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
        </span>
        <ChevronRight className="text-muted-foreground" />
      </Link>
    </li>
  )
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-10">
    <h2 className="mb-3 font-semibold">{title}</h2>
    {children}
  </section>
)

const creations = [
  { label: 'Une œuvre', to: '/admin/oeuvres/nouveau' },
  { label: 'Un artiste', to: '/admin/artistes/nouveau' },
  { label: 'Un événement', to: '/admin/evenements/nouveau' },
  { label: 'Une actualité', to: '/admin/actualites/nouveau' },
]

export function Dashboard() {
  const { data, loading, retry } = useLoad(load)
  return (
    <div className="max-w-3xl">
      <PageHead title="Accueil" />
      {loading ? <Waiting /> : !data ? <Failed onRetry={retry} /> : (
        <>
          <Block title="À traiter">
            {!data.orders.length && !data.messages.length ? (
              <p className="border-y py-6 text-muted-foreground">Rien à traiter, tout est à jour.</p>
            ) : (
              <ul className="divide-y border-y">
                {data.orders.map((o) => (
                  <Row key={o.id} to={`/admin/commandes/${o.id}`} icon={<Package />} title={`Commande de ${o.name}`} detail={`${orderNumber(o.number)}, ${euros(o.total_cents)}, ${formatDate(o.created_at)}`} />
                ))}
                {data.messages.map((m) => (
                  <Row key={m.id} to={`/admin/messages/${m.id}`} icon={<Mail />} title={`Message de ${m.name}`} detail={m.message} />
                ))}
              </ul>
            )}
          </Block>
          <Block title="Ajouter">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {creations.map((c) => <Button key={c.to} asChild variant="outline" className="h-12"><Link to={c.to}><Plus />{c.label}</Link></Button>)}
            </div>
          </Block>
          {data.checks.length > 0 && (
            <Block title="À vérifier sur le site">
              <ul className="divide-y border-y">
                {data.checks.map((c) => (
                  <Row key={c.to} to={`${c.to}?etat=a-verifier`} icon={<TriangleAlert className="text-amber-700" />} title={`${c.count} ${c.count > 1 ? c.many : c.one}`} />
                ))}
              </ul>
            </Block>
          )}
          <Block title={data.event && eventPeriod(data.event) === 'upcoming' ? 'Prochain événement' : 'En ce moment'}>
            {data.event ? (
              <Link to={`/admin/evenements/${data.event.id}`} className="flex items-center gap-5 rounded-md hover:bg-muted/50">
                {data.event.hero && <img src={data.event.hero.url} alt="" className="h-24 w-32 rounded object-cover" />}
                <span>
                  <span className="block font-medium">{data.event.title}</span>
                  <span className="block text-sm text-muted-foreground">{formatDateRange(data.event.start_at, data.event.end_at)}</span>
                </span>
              </Link>
            ) : <p className="text-muted-foreground">Aucun événement en cours ou à venir.</p>}
          </Block>
        </>
      )}
    </div>
  )
}
