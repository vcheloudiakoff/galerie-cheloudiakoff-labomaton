import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronLeft, ExternalLink, X } from 'lucide-react'
import { ApiError, publicApi } from '@/api/client'
import { Stage, StageCounter } from '@/components/public/Stage'
import { LoadError, Loading, NotFound, Seo } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { useLoad } from '@/hooks/useLoad'
import { cn } from '@/lib/utils'

export function ArtworkDetail() {
  const { artistSlug = '', artworkSlug } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [fullscreen, setFullscreen] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const { data: artist, error, loading, retry } = useLoad(() => publicApi.getArtist(artistSlug), artistSlug)

  // Toutes les images de l'artiste se suivent ; une œuvre peut en avoir plusieurs.
  const slides = (artist?.artworks ?? []).flatMap((artwork) => {
    const images = artwork.media.length ? artwork.media : [undefined]
    return images.map((media, i) => ({
      artwork,
      key: `${artwork.id}-${i}`,
      url: media?.url,
      alt: media?.alt || artwork.title,
      to: `/artistes/${artistSlug}/oeuvres/${artwork.slug}${i ? `?image=${i + 1}` : ''}`,
    }))
  })
  const first = slides.findIndex((s) => s.artwork.slug === artworkSlug)
  const wanted = first + Math.max(1, Number(params.get('image')) || 1) - 1
  const index = slides[wanted]?.artwork.slug === artworkSlug ? wanted : first
  const slide = slides[index]
  const at = (i: number) => slides[(i + slides.length) % slides.length]
  const many = slides.length > 1

  // `replace` : le bouton « retour » ramène à l'artiste, sans repasser par chaque œuvre vue.
  const step = (direction: 1 | -1) =>
    navigate(at(index + direction).to, { replace: true, state: { keepScroll: true } })
  const latestStep = useRef(step)
  latestStep.current = step

  useEffect(() => {
    if (!many) return
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key === 'ArrowLeft') latestStep.current(-1)
      if (event.key === 'ArrowRight') latestStep.current(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [many])

  // Images voisines chargées d'avance, et miniature courante ramenée au centre.
  const neighbours = many && slide ? [at(index + 1).url, at(index - 1).url].join('\n') : ''
  useEffect(() => {
    for (const url of neighbours.split('\n')) if (url) new Image().src = url
    const list = strip.current
    const current = list?.querySelector<HTMLElement>('[aria-current]')
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.clientWidth) / 2
  }, [neighbours, slide?.key])

  if (loading) return <Loading />
  if (error && !(error instanceof ApiError && error.status === 404)) return <LoadError onRetry={retry} />
  if (!artist || !slide) {
    return <NotFound title="Œuvre introuvable" to="/artistes" label="Voir les artistes" />
  }

  const { artwork } = slide
  const details = [
    ['Année', artwork.year],
    ['Technique', artwork.medium],
    ['Dimensions', artwork.dimensions],
    ['Prix', artwork.price_note],
  ].filter(([, value]) => value)

  return (
    <div className="container py-6 md:py-8">
      <Seo
        title={`${artwork.title}, ${artist.name}`}
        description={[artwork.title, artist.name, artwork.medium, artwork.dimensions].filter(Boolean).join(' – ')}
      />
      <Link
        to={`/artistes/${artistSlug}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
      >
        <ChevronLeft className="h-4 w-4" />
        {artist.name}
      </Link>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem] gap-6 lg:gap-12">
        <div className="min-w-0">
          <Stage
            slide={slide}
            onStep={many ? step : undefined}
            onOpen={() => setFullscreen(true)}
            className="h-[60vh] lg:h-[calc(100vh-17.5rem)] lg:min-h-[420px]"
          />
          {many && (
            <>
              <div className="mt-2 sm:mt-4"><StageCounter index={index} count={slides.length} onStep={step} /></div>
              <div ref={strip} className="relative flex gap-2 overflow-x-auto mt-2 sm:mt-4 p-1">
                {slides.map((s, i) => (
                  <Link
                    key={s.key} to={s.to} replace state={{ keepScroll: true }}
                    aria-label={s.artwork.title} aria-current={i === index || undefined}
                    className={cn(
                      'h-16 w-16 shrink-0 bg-muted transition-opacity first:ml-auto last:mr-auto',
                      i === index ? 'ring-1 ring-offset-2 ring-foreground' : 'opacity-55 hover:opacity-100'
                    )}
                  >
                    {s.url && <img src={s.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="lg:pt-6">
          <h1 className="font-serif text-3xl mb-1">{artwork.title}</h1>
          <Link to={`/artistes/${artistSlug}`} className="text-lg text-muted-foreground hover:text-foreground">
            {artist.name}
          </Link>
          <dl className="mt-6 space-y-3">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {artwork.artsper_url && (
            <Button asChild className="mt-8 w-full">
              <a href={artwork.artsper_url} target="_blank" rel="noopener noreferrer">
                Voir sur Artsper
                <ExternalLink className="ml-2 h-4 w-4" />
              </a>
            </Button>
          )}
        </div>
      </div>

      <Dialog.Root open={fullscreen} onOpenChange={setFullscreen}>
        <Dialog.Portal>
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-50 bg-background flex flex-col p-4 sm:p-6 focus:outline-none animate-in fade-in duration-200"
          >
            <Dialog.Close aria-label="Fermer" className="self-end h-11 w-11 flex items-center justify-center shrink-0">
              <X className="h-7 w-7" strokeWidth={1.25} />
            </Dialog.Close>
            <Stage slide={slide} onStep={many ? step : undefined} className="flex-1 min-h-0" />
            <div className="shrink-0 pt-4 text-center">
              <Dialog.Title className="font-medium">{artwork.title}</Dialog.Title>
              {many && <StageCounter index={index} count={slides.length} onStep={step} />}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
