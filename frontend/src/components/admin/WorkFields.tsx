import { ImageField } from '@/components/admin/ImageField'
import { Field, Select, type Tab } from '@/components/admin/ui'
import { Input } from '@/components/ui/input'
import type { ArtworkWithMedia, Media } from '@/types'

export const workTabs: Tab[] = [
  { to: '/admin/oeuvres', label: 'Œuvres uniques' },
  { to: '/admin/editions', label: 'Éditions' },
]

type Artist = { id: string; name: string; published: boolean }

export type WorkValues = {
  artist: string
  title: string
  year: string
  medium: string
  dimensions: string
  price: string
  artsper: string
  media: Media[]
  published: boolean
}

export const workValues = (work: ArtworkWithMedia | null, params: URLSearchParams): WorkValues => ({
  artist: work?.artist_id ?? params.get('artiste') ?? '',
  title: work?.title ?? '',
  year: work?.year?.toString() ?? '',
  medium: work?.medium ?? '',
  dimensions: work?.dimensions ?? '',
  price: work?.price_note ?? '',
  artsper: work?.artsper_url ?? '',
  media: work?.media ?? [],
  published: work?.published ?? false,
})

export const workPayload = (v: WorkValues) => ({
  artist_id: v.artist,
  title: v.title.trim(),
  year: v.year ? parseInt(v.year) : null,
  medium: v.medium || null,
  dimensions: v.dimensions || null,
  price_note: v.price || null,
  artsper_url: v.artsper || null,
  published: v.published,
  media_ids: v.media.map((m) => m.id),
})

export function ArtistSelect({ artists, value, onChange }: { artists: Artist[]; value: string; onChange: (id: string) => void }) {
  return (
    <Field label="Artiste" hint={artists.some((a) => a.id === value && !a.published) ? "Cet artiste est en brouillon : ses œuvres n'apparaissent pas sur le site." : undefined}>
      <Select required className="w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choisir…</option>
        {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
    </Field>
  )
}

/** Champs communs aux œuvres et aux éditions. */
export function WorkMain<V extends WorkValues>({ v, set, artists, mediumExample }: {
  v: V
  set: (change: Partial<V>) => void
  artists: Artist[]
  mediumExample: string
}) {
  const put = (change: Partial<WorkValues>) => set(change as Partial<V>)
  return (
    <>
      <ImageField multiple label="Images" value={v.media} artistId={v.artist} onChange={(media) => put({ media })} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Titre"><Input required value={v.title} onChange={(e) => put({ title: e.target.value })} /></Field>
        <ArtistSelect artists={artists} value={v.artist} onChange={(artist) => put({ artist })} />
        <Field label="Technique"><Input placeholder={mediumExample} value={v.medium} onChange={(e) => put({ medium: e.target.value })} /></Field>
        <Field label="Dimensions"><Input placeholder="100 x 80 cm" value={v.dimensions} onChange={(e) => put({ dimensions: e.target.value })} /></Field>
      </div>
    </>
  )
}

export function WorkSide<V extends WorkValues>({ v, set }: { v: V; set: (change: Partial<V>) => void }) {
  const put = (change: Partial<WorkValues>) => set(change as Partial<V>)
  return (
    <>
      <Field label="Année"><Input type="number" inputMode="numeric" value={v.year} onChange={(e) => put({ year: e.target.value })} /></Field>
      <Field label="Prix"><Input placeholder="Sur demande" value={v.price} onChange={(e) => put({ price: e.target.value })} /></Field>
      <Field label="Lien Artsper"><Input type="url" placeholder="https://" value={v.artsper} onChange={(e) => put({ artsper: e.target.value })} /></Field>
    </>
  )
}
