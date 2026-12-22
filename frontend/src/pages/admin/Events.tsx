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
import { MediaPicker } from '@/components/admin/MediaPicker'
import { ArtistPicker } from '@/components/admin/ArtistPicker'
import { MarkdownEditor } from '@/components/admin/MarkdownEditor'
import { formatDateRange, toLocalInput } from '@/lib/utils'
import { RowActions } from '@/components/admin/RowActions'
import type { EventWithDetails, Media, ArtistWithPortrait } from '@/types'

export function AdminEvents() {
  const [events, setEvents] = useState<EventWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<EventWithDetails | null>(null)
  const [creating, setCreating] = useState(false)

  const loadEvents = () => {
    setLoading(true)
    adminApi.listEvents(search || undefined)
      .then(setEvents)
      .catch(notifyError)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = setTimeout(loadEvents, 300)
    return () => clearTimeout(timer)
  }, [search])

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet événement ?')) return
    try {
      await adminApi.deleteEvent(id)
      setEvents(events.filter(e => e.id !== id))
    } catch (error) {
      notifyError(error)
    }
  }

  const handleTogglePublish = async (event: EventWithDetails) => {
    try {
      const updated = await adminApi.toggleEventPublish(event.id)
      setEvents(events.map(e => e.id === updated.id ? { ...e, published: updated.published, published_at: updated.published_at } : e))
    } catch (error) {
      notifyError(error)
    }
  }

  const handleSave = async (data: Partial<EventWithDetails> & { artist_ids?: string[] }) => {
    try {
      if (editing) {
        await adminApi.updateEvent(editing.id, data)
      } else {
        await adminApi.createEvent(data)
      }
      setEditing(null)
      setCreating(false)
      notify('Enregistré')
      loadEvents()
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <>
      <Helmet>
        <title>Événements - Admin</title>
      </Helmet>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-semibold">Événements</h1>
          <Button onClick={() => { setEditing(null); setCreating(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Nouveau
          </Button>
        </div>

        <div className={creating || editing ? 'hidden' : 'relative mb-6'}>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {(creating || editing) && (
          <EventForm
            key={editing?.id ?? 'new'}
            event={editing}
            onSave={handleSave}
            onCancel={() => { setEditing(null); setCreating(false) }}
          />
        )}

        {creating || editing ? null : loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : events.length === 0 ? (
          <p className="text-muted-foreground text-center py-12">Aucun événement</p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <div
                key={event.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div
                  className="flex-1 min-w-0 cursor-pointer"
                  onClick={() => setEditing(event)}
                >
                  <h3 className="font-semibold truncate">{event.title}</h3>
                  <p className="text-sm text-muted-foreground">
                    {formatDateRange(event.start_at, event.end_at)}
                  </p>
                </div>
                <RowActions
                  published={event.published}
                  href={`/evenements/${event.slug}`}
                  onToggle={() => handleTogglePublish(event)}
                  onEdit={() => setEditing(event)}
                  onDelete={() => handleDelete(event.id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function EventForm({
  event,
  onSave,
  onCancel,
}: {
  event: EventWithDetails | null
  onSave: (data: Partial<EventWithDetails> & { artist_ids?: string[]; hero_media_id?: string | null }) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(event?.title || '')
  const [startAt, setStartAt] = useState(toLocalInput(event?.start_at))
  const [endAt, setEndAt] = useState(toLocalInput(event?.end_at))
  const [location, setLocation] = useState(event?.location || '')
  const [description, setDescription] = useState(event?.description_md || '')
  const [published, setPublished] = useState(event?.published || false)
  const [heroId, setHeroId] = useState<string | null>(event?.hero_media_id || null)
  const [hero, setHero] = useState<Media | null>(event?.hero || null)
  const [artistIds, setArtistIds] = useState<string[]>(event?.artists?.map((a) => a.id) || [])
  const [artistPreviews, setArtistPreviews] = useState<ArtistWithPortrait[]>(event?.artists || [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({
      title,
      start_at: new Date(startAt).toISOString(),
      end_at: endAt ? new Date(endAt).toISOString() : null,
      location: location || null,
      description_md: description || null,
      published,
      hero_media_id: heroId,
      artist_ids: artistIds,
    })
  }

  const handleHeroChange = (mediaId: string | null, media: Media | null) => {
    setHeroId(mediaId)
    setHero(media)
  }

  const handleArtistsChange = (ids: string[], artists: ArtistWithPortrait[]) => {
    setArtistIds(ids)
    setArtistPreviews(artists)
  }

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{event ? 'Modifier' : 'Nouvel événement'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid md:grid-cols-[200px_1fr] gap-6">
            <MediaPicker
              value={heroId}
              onChange={handleHeroChange}
              label="Image principale"
              preview={hero}
            />
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Titre *</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Date de début *</Label>
                  <Input
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Date de fin</Label>
                  <Input
                    type="datetime-local"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Lieu</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Galerie Cheloudiakoff, Belfort"
                />
              </div>
            </div>
          </div>

          <ArtistPicker
            value={artistIds}
            onChange={handleArtistsChange}
            label="Artistes de l'événement"
            previews={artistPreviews}
          />

          <MarkdownEditor
            value={description}
            onChange={setDescription}
            rows={6}
            label="Description"
          />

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
