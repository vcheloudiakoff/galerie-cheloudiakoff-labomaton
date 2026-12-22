import { publicApi } from '@/api/client'
import { Empty, LoadError, Loading, Page, Seo, Tile, gridWide } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'
import { eventPeriod, formatDateRange } from '@/lib/utils'

const sections = [
  { period: 'current', title: 'En ce moment' },
  { period: 'upcoming', title: 'À venir' },
  { period: 'past', title: 'Passés' },
] as const

export function Events() {
  const { data: events, loading, retry } = useLoad(() => publicApi.getEvents())
  if (loading) return <Loading />
  if (!events) return <LoadError onRetry={retry} />

  return (
    <Page title="Événements">
      <Seo title="Événements" description="Expositions et événements de la Galerie Cheloudiakoff à Belfort." />
      {events.length === 0 && <Empty>Aucun événement pour le moment.</Empty>}
      <div className="space-y-16">
        {sections.map(({ period, title }) => {
          const list = events.filter((event) => eventPeriod(event) === period)
          if (list.length === 0) return null
          return (
            <section key={period}>
              <h2 className="font-serif text-2xl mb-6">{title}</h2>
              <div className={gridWide}>
                {list.map((event) => (
                  <Tile
                    key={event.id}
                    to={`/evenements/${event.slug}`}
                    image={event.hero}
                    title={event.title}
                    lines={[formatDateRange(event.start_at, event.end_at), event.location]}
                    wide
                  />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </Page>
  )
}
