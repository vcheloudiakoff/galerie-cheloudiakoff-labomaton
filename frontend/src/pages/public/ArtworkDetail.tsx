import { useEffect, useState, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { ChevronLeft, ChevronRight, X, ExternalLink, ZoomIn } from 'lucide-react'
import { publicApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import type { ArtistDetailResponse, ArtworkWithMedia } from '@/types'

export function ArtworkDetail() {
  const { artistSlug, artworkSlug } = useParams<{ artistSlug: string; artworkSlug: string }>()
  const navigate = useNavigate()
  const [artist, setArtist] = useState<ArtistDetailResponse | null>(null)
  const [artwork, setArtwork] = useState<ArtworkWithMedia | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  useEffect(() => {
    if (!artistSlug) return
    publicApi.getArtist(artistSlug)
      .then((data) => {
        setArtist(data)
        const found = data.artworks.find(a => a.slug === artworkSlug)
        if (found) {
          setArtwork(found)
        } else {
          setError('Oeuvre non trouvee')
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [artistSlug, artworkSlug])

  // Get current artwork index and siblings
  const artworkIndex = artist?.artworks.findIndex(a => a.slug === artworkSlug) ?? -1
  const prevArtwork = artworkIndex > 0 ? artist?.artworks[artworkIndex - 1] : null
  const nextArtwork = artworkIndex < (artist?.artworks.length ?? 0) - 1 ? artist?.artworks[artworkIndex + 1] : null

  // Navigate to previous/next artwork
  const goToPrevArtwork = useCallback(() => {
    if (prevArtwork) {
      navigate(`/artistes/${artistSlug}/oeuvres/${prevArtwork.slug}`)
    }
  }, [prevArtwork, artistSlug, navigate])

  const goToNextArtwork = useCallback(() => {
    if (nextArtwork) {
      navigate(`/artistes/${artistSlug}/oeuvres/${nextArtwork.slug}`)
    }
  }, [nextArtwork, artistSlug, navigate])

  // Keyboard navigation
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (lightboxOpen) {
      if (e.key === 'Escape') setLightboxOpen(false)
      // In lightbox: navigate images if multiple, otherwise navigate artworks
      if (e.key === 'ArrowLeft') {
        if (artwork && artwork.media.length > 1 && currentImageIndex > 0) {
          setCurrentImageIndex(i => i - 1)
        } else {
          goToPrevArtwork()
        }
      }
      if (e.key === 'ArrowRight') {
        if (artwork && artwork.media.length > 1 && currentImageIndex < artwork.media.length - 1) {
          setCurrentImageIndex(i => i + 1)
        } else {
          goToNextArtwork()
        }
      }
    } else {
      if (e.key === 'ArrowLeft') goToPrevArtwork()
      if (e.key === 'ArrowRight') goToNextArtwork()
      if (e.key === 'Escape') {
        navigate(`/artistes/${artistSlug}`)
      }
    }
  }, [lightboxOpen, artwork, currentImageIndex, goToPrevArtwork, goToNextArtwork, artistSlug, navigate])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // Reset image index when artwork changes
  useEffect(() => {
    setCurrentImageIndex(0)
  }, [artworkSlug])

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (error || !artist || !artwork) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold mb-4">Oeuvre non trouvee</h1>
        <Button asChild>
          <Link to={`/artistes/${artistSlug}`}>Retour a l'artiste</Link>
        </Button>
      </div>
    )
  }

  const currentImage = artwork.media[currentImageIndex]

  return (
    <>
      <Helmet>
        <title>{artwork.title} - {artist.name} - Galerie Cheloudiakoff</title>
        <meta name="description" content={`${artwork.title} par ${artist.name}${artwork.medium ? ` - ${artwork.medium}` : ''}${artwork.dimensions ? ` - ${artwork.dimensions}` : ''}`} />
      </Helmet>

      {/* Lightbox */}
      {lightboxOpen && currentImage && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Close button */}
          <button
            className="absolute top-4 right-4 text-white/80 hover:text-white p-2 z-10"
            onClick={() => setLightboxOpen(false)}
          >
            <X className="h-8 w-8" />
          </button>

          {/* Artwork info in lightbox */}
          <div className="absolute top-4 left-4 text-white/90 z-10">
            <h2 className="text-lg font-semibold">{artwork.title}</h2>
            <p className="text-sm text-white/70">{artist?.name}</p>
            <p className="text-xs text-white/50 mt-1">
              {artworkIndex + 1} / {artist?.artworks.length}
            </p>
          </div>

          {/* Left navigation - previous artwork or previous image */}
          <button
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/60 hover:text-white p-3 rounded-full hover:bg-white/10 transition-colors z-10"
            onClick={(e) => {
              e.stopPropagation()
              if (artwork.media.length > 1 && currentImageIndex > 0) {
                setCurrentImageIndex(i => i - 1)
              } else if (prevArtwork) {
                goToPrevArtwork()
              }
            }}
            disabled={artwork.media.length <= 1 && !prevArtwork}
            style={{ opacity: (artwork.media.length <= 1 && !prevArtwork) ? 0.2 : 1 }}
          >
            <ChevronLeft className="h-12 w-12" />
          </button>

          {/* Main image */}
          <img
            src={currentImage.url}
            alt={currentImage.alt || artwork.title}
            className="max-h-[85vh] max-w-[80vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Right navigation - next image or next artwork */}
          <button
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/60 hover:text-white p-3 rounded-full hover:bg-white/10 transition-colors z-10"
            onClick={(e) => {
              e.stopPropagation()
              if (artwork.media.length > 1 && currentImageIndex < artwork.media.length - 1) {
                setCurrentImageIndex(i => i + 1)
              } else if (nextArtwork) {
                goToNextArtwork()
              }
            }}
            disabled={artwork.media.length <= 1 && !nextArtwork}
            style={{ opacity: (artwork.media.length <= 1 && !nextArtwork) ? 0.2 : 1 }}
          >
            <ChevronRight className="h-12 w-12" />
          </button>

          {/* Bottom info - image counter if multiple images */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4 z-10">
            {artwork.media.length > 1 && (
              <div className="text-white/80 text-sm bg-black/50 px-3 py-1 rounded-full">
                Image {currentImageIndex + 1} / {artwork.media.length}
              </div>
            )}
            {/* Thumbnails in lightbox */}
            {artwork.media.length > 1 && (
              <div className="flex gap-2">
                {artwork.media.map((m, i) => (
                  <button
                    key={m.id}
                    onClick={(e) => { e.stopPropagation(); setCurrentImageIndex(i) }}
                    className={`w-12 h-12 rounded overflow-hidden border-2 transition-all ${
                      i === currentImageIndex
                        ? 'border-white'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={m.url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <section className="py-8">
        <div className="container">
          {/* Navigation header */}
          <div className="flex items-center justify-between mb-6">
            <Link
              to={`/artistes/${artistSlug}`}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{artist.name}</span>
            </Link>

            <div className="flex items-center gap-2">
              {prevArtwork && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to={`/artistes/${artistSlug}/oeuvres/${prevArtwork.slug}`}>
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Precedent
                  </Link>
                </Button>
              )}
              <span className="text-sm text-muted-foreground">
                {artworkIndex + 1} / {artist.artworks.length}
              </span>
              {nextArtwork && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to={`/artistes/${artistSlug}/oeuvres/${nextArtwork.slug}`}>
                    Suivant
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-3 gap-8">
            {/* Main Image */}
            <div className="lg:col-span-2">
              {currentImage ? (
                <div
                  className="relative group cursor-zoom-in"
                  onClick={() => setLightboxOpen(true)}
                >
                  <img
                    src={currentImage.url}
                    alt={currentImage.alt || artwork.title}
                    className="w-full h-auto rounded-lg"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-lg flex items-center justify-center">
                    <ZoomIn className="h-12 w-12 text-white opacity-0 group-hover:opacity-80 transition-opacity" />
                  </div>
                </div>
              ) : (
                <div className="aspect-[4/3] bg-muted rounded-lg flex items-center justify-center">
                  <span className="text-muted-foreground">Pas d'image</span>
                </div>
              )}

              {/* Thumbnails */}
              {artwork.media.length > 1 && (
                <div className="flex gap-2 mt-4 overflow-x-auto pb-2">
                  {artwork.media.map((m, i) => (
                    <button
                      key={m.id}
                      onClick={() => setCurrentImageIndex(i)}
                      className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all ${
                        i === currentImageIndex
                          ? 'border-primary ring-2 ring-primary ring-offset-2'
                          : 'border-transparent hover:border-muted-foreground/50'
                      }`}
                    >
                      <img
                        src={m.url}
                        alt={m.alt || `Image ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Artwork Info */}
            <div>
              <h1 className="font-serif text-3xl font-bold mb-2">{artwork.title}</h1>
              <Link
                to={`/artistes/${artistSlug}`}
                className="text-lg text-muted-foreground hover:text-primary transition-colors"
              >
                {artist.name}
              </Link>

              <div className="mt-6 space-y-3">
                {artwork.year && (
                  <div>
                    <span className="text-sm text-muted-foreground">Annee</span>
                    <p className="font-medium">{artwork.year}</p>
                  </div>
                )}
                {artwork.medium && (
                  <div>
                    <span className="text-sm text-muted-foreground">Technique</span>
                    <p className="font-medium">{artwork.medium}</p>
                  </div>
                )}
                {artwork.dimensions && (
                  <div>
                    <span className="text-sm text-muted-foreground">Dimensions</span>
                    <p className="font-medium">{artwork.dimensions}</p>
                  </div>
                )}
                {artwork.price_note && (
                  <div>
                    <span className="text-sm text-muted-foreground">Prix</span>
                    <p className="font-medium">{artwork.price_note}</p>
                  </div>
                )}
              </div>

              {artwork.artsper_url && (
                <div className="mt-8">
                  <Button asChild className="w-full">
                    <a href={artwork.artsper_url} target="_blank" rel="noopener noreferrer">
                      Voir sur Artsper
                      <ExternalLink className="ml-2 h-4 w-4" />
                    </a>
                  </Button>
                </div>
              )}

              {/* Quick navigation to other artworks */}
              {artist.artworks.length > 1 && (
                <div className="mt-8 pt-8 border-t">
                  <h3 className="text-sm font-medium text-muted-foreground mb-4">
                    Autres oeuvres de {artist.name}
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {artist.artworks
                      .filter(a => a.id !== artwork.id)
                      .slice(0, 6)
                      .map((a) => (
                        <Link
                          key={a.id}
                          to={`/artistes/${artistSlug}/oeuvres/${a.slug}`}
                          className="aspect-square rounded overflow-hidden hover:opacity-80 transition-opacity"
                        >
                          {a.media[0] ? (
                            <img
                              src={a.media[0].url}
                              alt={a.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-muted" />
                          )}
                        </Link>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
