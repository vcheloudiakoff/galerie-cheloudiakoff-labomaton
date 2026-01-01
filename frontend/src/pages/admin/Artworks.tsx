import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Plus, Search, Pencil, Trash2, Eye, EyeOff, Images, Upload, X, Check } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MultiMediaPicker } from '@/components/admin/MediaPicker'
import type { ArtworkWithMedia, ArtistWithPortrait, Media } from '@/types'

export function AdminArtworks() {
  const [artworks, setArtworks] = useState<ArtworkWithMedia[]>([])
  const [artists, setArtists] = useState<ArtistWithPortrait[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterArtistId, setFilterArtistId] = useState('')
  const [editing, setEditing] = useState<ArtworkWithMedia | null>(null)
  const [creating, setCreating] = useState(false)
  const [batchMode, setBatchMode] = useState(false)

  const loadArtworks = () => {
    setLoading(true)
    Promise.all([
      adminApi.listArtworks(search || undefined),
      adminApi.listArtists(undefined, 1, 100),
    ])
      .then(([artworksData, artistsData]) => {
        setArtworks(artworksData)
        setArtists(artistsData)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = setTimeout(loadArtworks, 300)
    return () => clearTimeout(timer)
  }, [search])

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette oeuvre ?')) return
    try {
      await adminApi.deleteArtwork(id)
      setArtworks(artworks.filter(a => a.id !== id))
    } catch (error) {
      console.error(error)
    }
  }

  const handleSave = async (data: Partial<ArtworkWithMedia> & { media_ids?: string[] }) => {
    try {
      if (editing) {
        const updated = await adminApi.updateArtwork(editing.id, data)
        setArtworks(artworks.map(a => a.id === updated.id ? updated : a))
      } else {
        const created = await adminApi.createArtwork(data)
        setArtworks([created, ...artworks])
      }
      setEditing(null)
      setCreating(false)
    } catch (error) {
      console.error(error)
    }
  }

  const handleBatchCreate = async () => {
    // Reload all artworks to get complete data
    loadArtworks()
    setBatchMode(false)
  }

  const handleTogglePublish = async (artwork: ArtworkWithMedia) => {
    try {
      const updated = await adminApi.toggleArtworkPublish(artwork.id)
      setArtworks(artworks.map(a => a.id === updated.id ? { ...a, published: updated.published, published_at: updated.published_at } : a))
    } catch (error) {
      console.error(error)
    }
  }

  return (
    <>
      <Helmet>
        <title>Oeuvres - Admin</title>
      </Helmet>

      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Oeuvres</h1>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setBatchMode(true)}>
              <Images className="h-4 w-4 mr-2" />
              Creation en lot
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Nouvelle
            </Button>
          </div>
        </div>

        <div className="flex gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={filterArtistId}
            onChange={(e) => setFilterArtistId(e.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 min-w-[200px]"
          >
            <option value="">Tous les artistes</option>
            {artists.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>

        {batchMode && (
          <BatchArtworkCreator
            artists={artists}
            onComplete={() => handleBatchCreate()}
            onCancel={() => setBatchMode(false)}
          />
        )}

        {(creating || editing) && (
          <ArtworkForm
            artwork={editing}
            artists={artists}
            onSave={handleSave}
            onCancel={() => { setEditing(null); setCreating(false) }}
          />
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : artworks.length === 0 ? (
          <p className="text-muted-foreground text-center py-12">Aucune oeuvre</p>
        ) : (
          <div className="space-y-2">
            {artworks
              .filter((a) => !filterArtistId || a.artist_id === filterArtistId)
              .map((artwork) => (
              <div
                key={artwork.id}
                className="flex items-center gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div
                  className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer"
                  onClick={() => window.open(`/artistes/${artwork.artist_slug}`, '_blank')}
                >
                  <div className="w-16 h-16 rounded overflow-hidden bg-muted flex-shrink-0">
                    {artwork.media?.[0] ? (
                      <img
                        src={artwork.media[0].url}
                        alt={artwork.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">
                        No img
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate">{artwork.title}</h3>
                    <p className="text-sm text-muted-foreground">
                      {artwork.artist_name} {artwork.year && `(${artwork.year})`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleTogglePublish(artwork)}
                    title={artwork.published ? 'Depublier' : 'Publier'}
                  >
                    {artwork.published ? (
                      <Eye className="h-4 w-4 text-green-500" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(artwork)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(artwork.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function ArtworkForm({
  artwork,
  artists,
  onSave,
  onCancel,
}: {
  artwork: ArtworkWithMedia | null
  artists: ArtistWithPortrait[]
  onSave: (data: Partial<ArtworkWithMedia> & { media_ids?: string[] }) => void
  onCancel: () => void
}) {
  const [artistId, setArtistId] = useState(artwork?.artist_id || '')
  const [title, setTitle] = useState(artwork?.title || '')
  const [year, setYear] = useState(artwork?.year?.toString() || '')
  const [medium, setMedium] = useState(artwork?.medium || '')
  const [dimensions, setDimensions] = useState(artwork?.dimensions || '')
  const [priceNote, setPriceNote] = useState(artwork?.price_note || '')
  const [artsperUrl, setArtsperUrl] = useState(artwork?.artsper_url || '')
  const [published, setPublished] = useState(artwork?.published || false)
  const [mediaIds, setMediaIds] = useState<string[]>(artwork?.media?.map((m) => m.id) || [])
  const [mediaPreviews, setMediaPreviews] = useState<Media[]>(artwork?.media || [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({
      artist_id: artistId,
      title,
      year: year ? parseInt(year) : undefined,
      medium: medium || undefined,
      dimensions: dimensions || undefined,
      price_note: priceNote || undefined,
      artsper_url: artsperUrl || undefined,
      published,
      media_ids: mediaIds,
    })
  }

  const handleMediaChange = (ids: string[], mediaList: Media[]) => {
    setMediaIds(ids)
    setMediaPreviews(mediaList)
  }

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{artwork ? 'Modifier' : 'Nouvelle oeuvre'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <MultiMediaPicker
            value={mediaIds}
            onChange={handleMediaChange}
            label="Images de l'oeuvre"
            previews={mediaPreviews}
            artistId={artistId}
            artists={artists.map(a => ({ id: a.id, name: a.name }))}
          />

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Artiste *</Label>
              <select
                value={artistId}
                onChange={(e) => setArtistId(e.target.value)}
                required
                className="w-full h-10 rounded-md border border-input bg-background px-3"
              >
                <option value="">Selectionner...</option>
                {artists.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Titre *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid md:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label>Annee</Label>
              <Input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2024"
              />
            </div>
            <div className="space-y-2">
              <Label>Technique</Label>
              <Input
                value={medium}
                onChange={(e) => setMedium(e.target.value)}
                placeholder="Huile sur toile"
              />
            </div>
            <div className="space-y-2">
              <Label>Dimensions</Label>
              <Input
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                placeholder="100 x 80 cm"
              />
            </div>
            <div className="space-y-2">
              <Label>Note prix</Label>
              <Input
                value={priceNote}
                onChange={(e) => setPriceNote(e.target.value)}
                placeholder="Sur demande"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>URL Artsper</Label>
            <Input
              type="url"
              value={artsperUrl}
              onChange={(e) => setArtsperUrl(e.target.value)}
              placeholder="https://artsper.com/..."
            />
          </div>

          <div className="flex items-center gap-2">
            <Switch
              checked={published}
              onCheckedChange={setPublished}
            />
            <Label>Publie</Label>
          </div>

          <div className="flex gap-2">
            <Button type="submit">Enregistrer</Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              Annuler
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

// Batch artwork creation component
function BatchArtworkCreator({
  artists,
  onComplete,
  onCancel,
}: {
  artists: ArtistWithPortrait[]
  onComplete: () => void
  onCancel: () => void
}) {
  const [artistId, setArtistId] = useState('')
  const [media, setMedia] = useState<Media[]>([])
  const [selectedMedia, setSelectedMedia] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [step, setStep] = useState<'select' | 'edit'>('select')

  const handleArtistChange = (newArtistId: string) => {
    setArtistId(newArtistId)
    setSelectedMedia([])
    if (newArtistId) {
      adminApi.listMedia(1, 500, undefined, newArtistId).then(setMedia).catch(console.error)
    } else {
      setMedia([])
    }
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length || !artistId) return

    setUploading(true)
    try {
      const uploaded: Media[] = []
      for (const file of Array.from(files)) {
        const m = await adminApi.uploadMedia(file, undefined, undefined, undefined, artistId)
        uploaded.push(m)
      }
      setMedia([...uploaded, ...media])
      setSelectedMedia([...selectedMedia, ...uploaded.map(m => m.id)])
    } catch (error) {
      console.error(error)
    } finally {
      setUploading(false)
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedMedia(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    )
  }

  const selectAll = () => {
    setSelectedMedia(media.map(m => m.id))
  }

  const clearSelection = () => {
    setSelectedMedia([])
  }

  const proceedToEdit = () => {
    // Generate default titles from filenames
    const defaultTitles: Record<string, string> = {}
    for (const id of selectedMedia) {
      const m = media.find(x => x.id === id)
      if (m) {
        // Remove extension and UUID prefix if present
        let title = m.filename.replace(/\.[^/.]+$/, '')
        // If filename looks like a UUID, use "Sans titre"
        if (/^[0-9a-f-]{36}$/i.test(title)) {
          title = 'Sans titre'
        }
        defaultTitles[id] = title
      }
    }
    setTitles(defaultTitles)
    setStep('edit')
  }

  const handleCreate = async () => {
    if (!artistId || selectedMedia.length === 0) return

    setCreating(true)
    try {
      for (const mediaId of selectedMedia) {
        await adminApi.createArtwork({
          artist_id: artistId,
          title: titles[mediaId] || 'Sans titre',
          published: false,
          media_ids: [mediaId],
        })
      }
      onComplete()
    } catch (error) {
      console.error(error)
    } finally {
      setCreating(false)
    }
  }

  const selectedArtist = artists.find(a => a.id === artistId)

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Creation en lot</CardTitle>
      </CardHeader>
      <CardContent>
        {step === 'select' ? (
          <div className="space-y-4">
            {/* Artist selection */}
            <div className="space-y-2">
              <Label>1. Selectionnez l'artiste *</Label>
              <select
                value={artistId}
                onChange={(e) => handleArtistChange(e.target.value)}
                className="w-full h-10 rounded-md border border-input bg-background px-3"
              >
                <option value="">Choisir un artiste...</option>
                {artists.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>

            {artistId && (
              <>
                {/* Upload zone */}
                <div className="space-y-2">
                  <Label>2. Uploadez ou selectionnez des images</Label>
                  <div className="flex gap-2 mb-3">
                    <label className="cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleUpload}
                        className="hidden"
                        disabled={uploading}
                      />
                      <div className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors">
                        <Upload className="h-4 w-4" />
                        <span>{uploading ? 'Upload...' : 'Uploader des images'}</span>
                      </div>
                    </label>
                    {media.length > 0 && (
                      <>
                        <Button type="button" variant="outline" onClick={selectAll}>
                          Tout selectionner ({media.length})
                        </Button>
                        {selectedMedia.length > 0 && (
                          <Button type="button" variant="outline" onClick={clearSelection}>
                            Effacer
                          </Button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Media grid */}
                  {media.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8 border rounded-lg">
                      Aucune image pour {selectedArtist?.name}. Uploadez des images ci-dessus.
                    </p>
                  ) : (
                    <div className="grid grid-cols-6 gap-2 max-h-[400px] overflow-y-auto p-2 border rounded-lg">
                      {media.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleSelect(m.id)}
                          className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                            selectedMedia.includes(m.id)
                              ? 'border-primary ring-2 ring-primary ring-offset-1'
                              : 'border-transparent hover:border-muted-foreground/50'
                          }`}
                        >
                          <img
                            src={m.url}
                            alt={m.alt || m.filename}
                            className="w-full h-full object-cover"
                          />
                          {selectedMedia.includes(m.id) && (
                            <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                              <Check className="h-6 w-6 text-primary" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex gap-2 pt-4 border-t">
              <Button
                type="button"
                onClick={proceedToEdit}
                disabled={selectedMedia.length === 0}
              >
                Continuer ({selectedMedia.length} images)
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Modifiez les titres si necessaire. Chaque image creera une oeuvre pour {selectedArtist?.name}.
            </p>

            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {selectedMedia.map((mediaId) => {
                const m = media.find(x => x.id === mediaId)
                if (!m) return null
                return (
                  <div key={mediaId} className="flex items-center gap-3 p-2 border rounded-lg">
                    <img
                      src={m.url}
                      alt=""
                      className="w-16 h-16 object-cover rounded"
                    />
                    <div className="flex-1">
                      <Input
                        value={titles[mediaId] || ''}
                        onChange={(e) => setTitles({ ...titles, [mediaId]: e.target.value })}
                        placeholder="Titre de l'oeuvre"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setSelectedMedia(selectedMedia.filter(id => id !== mediaId))
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )
              })}
            </div>

            <div className="flex gap-2 pt-4 border-t">
              <Button
                type="button"
                onClick={handleCreate}
                disabled={creating || selectedMedia.length === 0}
              >
                {creating ? 'Creation...' : `Creer ${selectedMedia.length} oeuvres`}
              </Button>
              <Button type="button" variant="outline" onClick={() => setStep('select')}>
                Retour
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                Annuler
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
