import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Plus, Search } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { notify, notifyError } from '@/components/ui/toaster'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MultiMediaPicker } from '@/components/admin/MediaPicker'
import { RowActions } from '@/components/admin/RowActions'
import type { EditionWithMedia, ArtistWithPortrait, Media } from '@/types'

export function AdminEditions() {
  const [editions, setEditions] = useState<EditionWithMedia[]>([])
  const [artists, setArtists] = useState<ArtistWithPortrait[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterArtistId, setFilterArtistId] = useState('')
  const [editing, setEditing] = useState<EditionWithMedia | null>(null)
  const [creating, setCreating] = useState(false)

  const loadEditions = () => {
    setLoading(true)
    Promise.all([
      adminApi.listEditions(search || undefined),
      adminApi.listArtists(undefined, 1, 100),
    ])
      .then(([editionsData, artistsData]) => {
        setEditions(editionsData)
        setArtists(artistsData)
      })
      .catch(notifyError)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = setTimeout(loadEditions, 300)
    return () => clearTimeout(timer)
  }, [search])

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette édition ?')) return
    try {
      await adminApi.deleteEdition(id)
      setEditions(editions.filter(e => e.id !== id))
    } catch (error) {
      notifyError(error)
    }
  }

  const handleSave = async (data: Partial<EditionWithMedia> & { media_ids?: string[] }) => {
    try {
      if (editing) {
        await adminApi.updateEdition(editing.id, data)
      } else {
        await adminApi.createEdition(data)
      }
      setEditing(null)
      setCreating(false)
      notify('Enregistré')
      loadEditions()
    } catch (error) {
      notifyError(error)
    }
  }

  const handleTogglePublish = async (edition: EditionWithMedia) => {
    try {
      const updated = await adminApi.toggleEditionPublish(edition.id)
      setEditions(editions.map(e => e.id === updated.id ? { ...e, published: updated.published, published_at: updated.published_at } : e))
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <>
      <Helmet>
        <title>Éditions - Admin</title>
      </Helmet>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-semibold">Éditions</h1>
          <Button onClick={() => { setEditing(null); setCreating(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvelle
          </Button>
        </div>

        <div className={creating || editing ? 'hidden' : 'flex flex-col sm:flex-row gap-4 mb-6'}>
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

        {(creating || editing) && (
          <EditionForm
            key={editing?.id ?? 'new'}
            edition={editing}
            artists={artists}
            onSave={handleSave}
            onCancel={() => { setEditing(null); setCreating(false) }}
          />
        )}

        {creating || editing ? null : loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : editions.length === 0 ? (
          <p className="text-muted-foreground text-center py-12">Aucune édition</p>
        ) : (
          <div className="space-y-2">
            {editions
              .filter((e) => !filterArtistId || e.artist_id === filterArtistId)
              .map((edition) => (
              <div
                key={edition.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div
                  className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer"
                  onClick={() => setEditing(edition)}
                >
                  <div className="w-16 h-16 rounded overflow-hidden bg-muted flex-shrink-0">
                    {edition.media?.[0] ? (
                      <img
                        src={edition.media[0].url}
                        alt={edition.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">
                        Pas d'image
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate">{edition.title}</h3>
                    <p className="text-sm text-muted-foreground">
                      {edition.artist_name} {edition.year && `(${edition.year})`}
                      {edition.edition_size && ` - ${edition.edition_size}`}
                    </p>
                  </div>
                </div>
                <RowActions
                  published={edition.published}
                  href={`/artistes/${edition.artist_slug}`}
                  onToggle={() => handleTogglePublish(edition)}
                  onEdit={() => setEditing(edition)}
                  onDelete={() => handleDelete(edition.id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function EditionForm({
  edition,
  artists,
  onSave,
  onCancel,
}: {
  edition: EditionWithMedia | null
  artists: ArtistWithPortrait[]
  onSave: (data: Partial<EditionWithMedia> & { media_ids?: string[] }) => void
  onCancel: () => void
}) {
  const [artistId, setArtistId] = useState(edition?.artist_id || '')
  const [title, setTitle] = useState(edition?.title || '')
  const [year, setYear] = useState(edition?.year?.toString() || '')
  const [medium, setMedium] = useState(edition?.medium || '')
  const [dimensions, setDimensions] = useState(edition?.dimensions || '')
  const [editionSize, setEditionSize] = useState(edition?.edition_size || '')
  const [priceNote, setPriceNote] = useState(edition?.price_note || '')
  const [artsperUrl, setArtsperUrl] = useState(edition?.artsper_url || '')
  const [published, setPublished] = useState(edition?.published || false)
  const [mediaIds, setMediaIds] = useState<string[]>(edition?.media?.map((m) => m.id) || [])
  const [mediaPreviews, setMediaPreviews] = useState<Media[]>(edition?.media || [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({
      artist_id: artistId,
      title,
      year: year ? parseInt(year) : null,
      medium: medium || null,
      dimensions: dimensions || null,
      edition_size: editionSize || null,
      price_note: priceNote || null,
      artsper_url: artsperUrl || null,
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
        <CardTitle>{edition ? 'Modifier' : 'Nouvelle édition'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <MultiMediaPicker
            value={mediaIds}
            onChange={handleMediaChange}
            label="Images de l'édition"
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
                <option value="">Sélectionner...</option>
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
              <Label>Année</Label>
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
                placeholder="Lithographie"
              />
            </div>
            <div className="space-y-2">
              <Label>Dimensions</Label>
              <Input
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                placeholder="50 x 40 cm"
              />
            </div>
            <div className="space-y-2">
              <Label>Tirage</Label>
              <Input
                value={editionSize}
                onChange={(e) => setEditionSize(e.target.value)}
                placeholder="30 ex."
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Prix</Label>
              <Input
                value={priceNote}
                onChange={(e) => setPriceNote(e.target.value)}
                placeholder="Sur demande"
              />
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
          </div>

          <div className="flex items-center gap-2">
            <Switch
              checked={published}
              onCheckedChange={setPublished}
            />
            <Label>Publié</Label>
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
