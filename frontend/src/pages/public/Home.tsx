import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { publicApi } from '@/api/client'
import { LoadError, Loading, Seo, Tile, grid } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { useLoad } from '@/hooks/useLoad'
import { useGallery } from '@/lib/gallery'
import { eventPeriod, formatDate, formatDateRange } from '@/lib/utils'
import type { EventWithDetails } from '@/types'

const eventLabels = {
  current: 'Exposition en cours',
  upcoming: 'Prochaine exposition',
  past: 'Dernière exposition',
}

function SectionTitle({ title, to, link }: { title: string; to: string; link: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 mb-10">
      <h2 className="font-serif text-3xl md:text-4xl">{title}</h2>
      <Link to={to} className="text-sm underline underline-offset-4 hover:no-underline shrink-0">{link}</Link>
    </div>
  )
}

function FeaturedEvent({ event }: { event: EventWithDetails }) {
  const to = `/evenements/${event.slug}`
  return (
    <section className="container py-16 md:py-28 grid md:grid-cols-2 gap-10 md:gap-20 items-center">
      {event.hero && (
        <Link to={to} className="block">
          <img
            src={event.hero.url}
            alt={event.hero.alt || event.title}
            loading="lazy"
            className="w-full max-h-[80vh] object-contain"
          />
        </Link>
      )}
      <div>
        <p className="text-sm text-muted-foreground mb-4">{eventLabels[eventPeriod(event)]}</p>
        <h2 className="font-serif text-4xl lg:text-6xl leading-tight mb-6">{event.title}</h2>
        <p className="text-lg mb-10">{formatDateRange(event.start_at, event.end_at)}</p>
        <Button asChild size="lg">
          <Link to={to}>Voir l'exposition</Link>
        </Button>
      </div>
    </section>
  )
}

function VisitItem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-sm text-muted-foreground mb-2">{title}</h3>
      {children}
    </div>
  )
}

export function Home() {
  const gallery = useGallery()
  const { data, loading, retry } = useLoad(async () => {
    const [home, events, page] = await Promise.all([
      publicApi.getHome(),
      publicApi.getEvents(),
      // Le texte et l'image sont un plus : leur absence ne bloque pas l'accueil.
      publicApi.getPage('accueil').catch(() => null),
    ])
    // En cours, sinon la prochaine, sinon la dernière passée (l'API trie du plus récent au plus ancien).
    const featured = home.current_event ?? home.upcoming_events[0] ?? events[0]
    return { ...home, featured, page }
  })
  if (loading) return <Loading />
  if (!data) return <LoadError onRetry={retry} />

  const { page, featured } = data

  return (
    <div className="-mb-12">
      <Seo title="Art contemporain à Belfort" description="Galerie d'art contemporain à Belfort depuis 1989 : expositions, artistes et éditions." />

      {/* Le panneau reprend le noir du logo, qui s'y fond. */}
      <section className="bg-brand text-white grid md:grid-cols-2 md:h-[calc(100vh-4rem)] md:min-h-[560px]">
        <div className="flex flex-col items-center justify-center text-center px-6 py-12 md:py-6">
          <h1>
            <img src="/logo.png" alt={gallery.name} className="h-[46vh] md:h-[62vh] w-auto" />
          </h1>
          {page?.body_md && (
            <div className="text-white/75 md:text-lg mt-2">
              <ReactMarkdown>{page.body_md}</ReactMarkdown>
            </div>
          )}
        </div>
        {page?.hero && (
          <img
            src={page.hero.url}
            alt={page.hero.alt || ''}
            className="w-full h-[60vh] md:h-full min-h-0 object-cover"
          />
        )}
      </section>

      {featured && <FeaturedEvent event={featured} />}

      {data.featured_artists.length > 0 && (
        <section className="container pb-16 md:pb-28">
          <SectionTitle title="Artistes" to="/artistes" link="Tous les artistes" />
          <div className={grid}>
            {data.featured_artists.map((artist) => (
              <Tile key={artist.id} to={`/artistes/${artist.slug}`} image={artist.portrait} title={artist.name} />
            ))}
          </div>
        </section>
      )}

      {data.latest_posts.length > 0 && (
        <section className="container pb-16 md:pb-28">
          <SectionTitle title="Actualités" to="/actualites" link="Toutes les actualités" />
          <ul className="divide-y border-y">
            {data.latest_posts.map((post) => (
              <li key={post.id}>
                <Link
                  to={`/actualites/${post.slug}`}
                  className="group flex flex-col sm:flex-row sm:items-baseline gap-x-8 py-5"
                >
                  <span className="text-sm text-muted-foreground sm:w-40 shrink-0">
                    {formatDate(post.published_at || post.created_at)}
                  </span>
                  <span className="text-lg group-hover:underline underline-offset-4">{post.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-muted">
        <div className="container py-16 md:py-24 grid md:grid-cols-2 gap-10 md:gap-20">
          <div>
            <h2 className="font-serif text-3xl md:text-4xl mb-6">Visiter la galerie</h2>
            <p className="text-lg max-w-md mb-8">
              250 m² d'exposition dans une ancienne brasserie de la fin du XIXe siècle.
            </p>
            <Button variant="outline" asChild>
              <Link to="/galerie">Découvrir le lieu</Link>
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 gap-8 content-start">
            <VisitItem title="Adresse">
              {gallery.street}<br />{gallery.city}<br />
              <a href={gallery.mapUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4 hover:no-underline">
                Voir sur la carte
              </a>
            </VisitItem>
            <VisitItem title="Ouverture">
              {gallery.opening.map((line) => <span key={line} className="block">{line}</span>)}
            </VisitItem>
          </div>
        </div>
      </section>

      <section className="container py-12 md:py-16 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="font-serif text-2xl mb-2">Labomaton</h2>
          <p className="text-muted-foreground">Vos photos imprimées et encadrées par la galerie.</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/labomaton">Découvrir Labomaton</Link>
        </Button>
      </section>
    </div>
  )
}
