import { useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { ApiError, publicApi } from '@/api/client'
import { LoadError, Loading, NotFound, Page, Seo, Tile, grid } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'
import { formatDateRange } from '@/lib/utils'

export function EventDetail() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { data: event, error, loading, retry } = useLoad(() => publicApi.getEvent(slug), slug)

  if (loading) return <Loading />
  if (error instanceof ApiError && error.status === 404) {
    return <NotFound title="Événement introuvable" to="/evenements" label="Voir les événements" />
  }
  if (!event) return <LoadError onRetry={retry} />

  const dates = formatDateRange(event.start_at, event.end_at)
  return (
    <Page>
      <Seo title={event.title} description={[event.title, dates, event.location].filter(Boolean).join(' – ')} />
      <div className="grid md:grid-cols-2 gap-10 md:gap-16 items-start">
        {event.hero && (
          <img
            src={event.hero.url}
            alt={event.hero.alt || event.title}
            className="w-full max-h-[75vh] object-contain object-top"
          />
        )}
        <div>
          <h1 className="font-serif text-3xl md:text-4xl mb-4">{event.title}</h1>
          <p>{dates}</p>
          {event.location && <p className="text-muted-foreground">{event.location}</p>}
          {event.description_md && (
            <div className="prose mt-8">
              <ReactMarkdown>{event.description_md}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
      {event.artists.length > 0 && (
        <section className="mt-16">
          <h2 className="font-serif text-2xl mb-6">{event.artists.length > 1 ? 'Artistes' : 'Artiste'}</h2>
          <div className={grid}>
            {event.artists.map((artist) => (
              <Tile
                key={artist.id}
                to={artist.published ? `/artistes/${artist.slug}` : undefined}
                image={artist.portrait}
                title={artist.name}
              />
            ))}
          </div>
        </section>
      )}
    </Page>
  )
}
