import { X } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Collection } from '@/components/admin/Collection'
import { ImageField } from '@/components/admin/ImageField'
import { MarkdownEditor } from '@/components/admin/MarkdownEditor'
import { Field, Select } from '@/components/admin/ui'
import { Input } from '@/components/ui/input'
import { sorted, useList } from '@/hooks/useList'
import { eventPeriod, formatDateRange, toLocalInput } from '@/lib/utils'
import type { EventWithDetails } from '@/types'

const api = {
  list: () => adminApi.listEvents(),
  create: adminApi.createEvent,
  update: adminApi.updateEvent,
  remove: adminApi.deleteEvent,
  toggle: adminApi.toggleEventPublish,
}
const loadArtists = sorted(() => adminApi.listArtists())
const periods = { current: 'En ce moment', upcoming: 'À venir', past: 'Passé' }

function EventArtists({ artists, value, onChange }: {
  artists: { id: string; name: string }[]
  value: { id: string; name: string }[]
  onChange: (value: { id: string; name: string }[]) => void
}) {
  return (
    <div>
      <Field label="Artistes">
        <Select
          className="w-full" value=""
          onChange={(e) => {
            const artist = artists.find((a) => a.id === e.target.value)
            if (artist) onChange([...value, { id: artist.id, name: artist.name }])
          }}
        >
          <option value="">Ajouter un artiste…</option>
          {artists.filter((a) => !value.some((v) => v.id === a.id)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2 mt-3">
          {value.map((a) => (
            <li key={a.id} className="flex items-center rounded-full bg-muted pl-3 text-sm">
              {a.name}
              <button type="button" aria-label={`Retirer ${a.name}`} className="flex h-9 w-9 items-center justify-center" onClick={() => onChange(value.filter((v) => v.id !== a.id))}>
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function AdminEvents() {
  const artists = useList(loadArtists) ?? []
  return (
    <Collection
      title="Événements" path="/admin/evenements" api={api}
      words={{ create: 'Nouvel événement', remove: 'Supprimer cet événement', empty: 'Aucun événement pour le moment.' }}
      name={(e) => e.title}
      detail={(e) => `${periods[eventPeriod(e)]}, ${formatDateRange(e.start_at, e.end_at).replace(/^./, (c) => c.toLowerCase())}`}
      image={(e) => e.hero}
      href={(e) => `/evenements/${e.slug}`}
      toValues={(e: EventWithDetails | null) => ({
        title: e?.title ?? '',
        start: toLocalInput(e?.start_at),
        end: toLocalInput(e?.end_at),
        location: e?.location ?? '',
        description: e?.description_md ?? '',
        hero: e?.hero ? [e.hero] : [],
        artists: (e?.artists ?? []).map(({ id, name }) => ({ id, name })),
        published: e?.published ?? false,
      })}
      toPayload={(v) => ({
        title: v.title.trim(),
        start_at: new Date(v.start).toISOString(),
        end_at: v.end ? new Date(v.end).toISOString() : null,
        location: v.location || null,
        description_md: v.description || null,
        hero_media_id: v.hero[0]?.id ?? null,
        artist_ids: v.artists.map((a) => a.id),
        published: v.published,
      })}
      main={(v, set) => (
        <>
          <Field label="Titre"><Input required value={v.title} onChange={(e) => set({ title: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Début"><Input required type="datetime-local" value={v.start} onChange={(e) => set({ start: e.target.value })} /></Field>
            <Field label="Fin" hint="Sans date de fin, il reste affiché « en ce moment ».">
              <Input type="datetime-local" min={v.start || undefined} value={v.end} onChange={(e) => set({ end: e.target.value })} />
            </Field>
          </div>
          <MarkdownEditor label="Description" value={v.description} onChange={(description) => set({ description })} />
        </>
      )}
      side={(v, set) => (
        <>
          <ImageField label="Image" value={v.hero} onChange={(hero) => set({ hero })} />
          <EventArtists artists={artists} value={v.artists} onChange={(next) => set({ artists: next })} />
          <Field label="Lieu"><Input placeholder="Galerie Cheloudiakoff, Belfort" value={v.location} onChange={(e) => set({ location: e.target.value })} /></Field>
        </>
      )}
    />
  )
}
