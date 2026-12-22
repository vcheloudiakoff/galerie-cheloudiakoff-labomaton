import { useParams, Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { ChevronLeft } from 'lucide-react'
import { ApiError, publicApi } from '@/api/client'
import { Empty, LoadError, Loading, NotFound, Page, Seo, Tile, gridWide } from '@/components/public/ui'
import { EditionTile } from '@/components/public/EditionTile'
import { useLoad } from '@/hooks/useLoad'

export function ArtistDetail() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { data: artist, error, loading, retry } = useLoad(() => publicApi.getArtist(slug), slug)

  if (loading) return <Loading />
  if (error instanceof ApiError && error.status === 404) {
    return <NotFound title="Artiste introuvable" to="/artistes" label="Voir les artistes" />
  }
  if (!artist) return <LoadError onRetry={retry} />

  // Le portrait est souvent une œuvre déjà visible plus bas : on ne la montre pas deux fois.
  const shown = new Set([...artist.artworks, ...artist.editions].flatMap((w) => w.media.map((m) => m.id)))
  const portrait = artist.portrait && !shown.has(artist.portrait.id) ? artist.portrait : null
  const links = [
    { href: artist.artsper_url, label: 'Artsper' },
    { href: artist.website_url, label: 'Site web' },
    { href: artist.instagram_url, label: 'Instagram' },
  ].filter((link) => link.href)

  return (
    <Page>
      <Seo
        title={artist.name}
        description={`${artist.name} à la Galerie Cheloudiakoff, Belfort : œuvres et éditions.`}
      />
      <Link
        to="/artistes"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ChevronLeft className="h-4 w-4" />
        Artistes
      </Link>

      <div className="flex flex-col md:flex-row gap-8 mb-12">
        {portrait && (
          <img
            src={portrait.url}
            alt={portrait.alt || artist.name}
            className="w-full md:w-72 aspect-[4/3] object-cover"
          />
        )}
        <div className="max-w-2xl">
          <h1 className="font-serif text-3xl md:text-4xl mb-4">{artist.name}</h1>
          {artist.bio_md && (
            <div className="prose text-muted-foreground">
              <ReactMarkdown>{artist.bio_md}</ReactMarkdown>
            </div>
          )}
          {links.length > 0 && (
            <div className="flex gap-6 text-sm mt-4">
              {links.map((link) => (
                <a
                  key={link.label}
                  href={link.href!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:no-underline"
                >
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {artist.artworks.length === 0 && artist.editions.length === 0 && (
        <Empty>Aucune œuvre en ligne pour le moment.</Empty>
      )}

      {artist.artworks.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl mb-6">Œuvres</h2>
          <div className={gridWide}>
            {artist.artworks.map((artwork) => (
              <Tile
                key={artwork.id}
                to={`/artistes/${slug}/oeuvres/${artwork.slug}`}
                image={artwork.media[0]}
                title={artwork.title}
                lines={[[artwork.medium, artwork.year].filter(Boolean).join(', '), artwork.dimensions]}
                whole
              />
            ))}
          </div>
        </section>
      )}

      {artist.editions.length > 0 && (
        <section className="mt-16">
          <h2 className="font-serif text-2xl mb-6">Éditions</h2>
          <div className={gridWide}>
            {artist.editions.map((edition) => (
              <EditionTile key={edition.id} edition={edition} />
            ))}
          </div>
        </section>
      )}
    </Page>
  )
}
