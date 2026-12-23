import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi } from '@/api/client'
import { ask } from '@/components/admin/Confirm'
import { artistsOf, DropZone, matches, UploadButton, useUpload } from '@/components/admin/ImageField'
import { Field, Nothing, PageHead, SearchInput, Select, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { notify, notifyError } from '@/components/ui/toaster'
import { sorted, useList } from '@/hooks/useList'
import type { Media } from '@/types'

type Use = { id: string; label: string; to: string }

/** Tous les endroits où une image est utilisée. */
async function loadUses(): Promise<Use[]> {
  const [artists, artworks, editions, events, posts, pages] = await Promise.all([
    adminApi.listArtists(), adminApi.listArtworks(), adminApi.listEditions(), adminApi.listEvents(), adminApi.listPosts(), adminApi.listPages(),
  ])
  const one = (media: { id: string } | null, label: string, to: string) => (media ? [{ id: media.id, label, to }] : [])
  return [
    ...artists.flatMap((a) => one(a.portrait, `Portrait de ${a.name}`, `/admin/artistes/${a.id}`)),
    ...artworks.flatMap((w) => w.media.map((m) => ({ id: m.id, label: `Œuvre « ${w.title} »`, to: `/admin/oeuvres/${w.id}` }))),
    ...editions.flatMap((e) => e.media.map((m) => ({ id: m.id, label: `Édition « ${e.title} »`, to: `/admin/editions/${e.id}` }))),
    ...events.flatMap((e) => one(e.hero, `Événement « ${e.title} »`, `/admin/evenements/${e.id}`)),
    ...posts.flatMap((p) => one(p.hero, `Actualité « ${p.title} »`, `/admin/actualites/${p.id}`)),
    ...pages.flatMap((p) => one(p.hero, `Page ${p.title}`, `/admin/pages/${p.key}`)),
  ]
}
const loadArtists = sorted(() => adminApi.listArtists())

function Details({ media, uses, artists, onClose, onChange, onDelete }: {
  media: Media
  uses: Use[] | undefined
  artists: { id: string; name: string }[]
  onClose: () => void
  onChange: (media: Media) => void
  onDelete: () => void
}) {
  const [alt, setAlt] = useState(media.alt ?? '')
  const [artist, setArtist] = useState(media.artist_id ?? '')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      const updated = await adminApi.updateMedia(media.id, { alt, artist_id: artist || undefined })
      onChange({ ...media, ...updated, artist_name: artists.find((a) => a.id === artist)?.name ?? null })
      notify('Enregistré')
      onClose()
    } catch (error) {
      notifyError(error)
      setBusy(false)
    }
  }
  const remove = async () => {
    const text = uses?.length
      ? `Elle est utilisée ici, et en disparaîtra :\n${uses.map((u) => `• ${u.label}`).join('\n')}`
      : 'Cette action est définitive.'
    if (!(await ask({ title: 'Supprimer cette image ?', text, action: 'Supprimer' }))) return
    try {
      await adminApi.deleteMedia(media.id)
      onDelete()
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <Dialog
      title="Image" onClose={onClose}
      footer={
        <>
          {/* Sans la liste des usages, on ne pourrait pas prévenir de ce qui va disparaître. */}
          <Button variant="ghost" className="mr-auto text-red-700 hover:text-red-700" disabled={!uses} onClick={remove}>Supprimer</Button>
          <Button disabled={busy} onClick={save}>Enregistrer</Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-6">
        <img src={media.url} alt="" className="max-h-[50vh] w-full bg-muted object-contain" />
        <div className="space-y-5">
          <Field label="Description" hint="Lue aux personnes malvoyantes et par les moteurs de recherche.">
            <Input value={alt} onChange={(e) => setAlt(e.target.value)} />
          </Field>
          <Field label="Artiste">
            <Select className="w-full" value={artist} onChange={(e) => setArtist(e.target.value)}>
              {!media.artist_id && <option value="">Aucun</option>}
              {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <div className="text-sm">
            <p className="font-medium mb-1.5">Utilisée dans</p>
            {!uses ? <p className="text-muted-foreground">Recherche…</p> : !uses.length ? <p className="text-muted-foreground">Nulle part pour le moment</p> : (
              <ul className="space-y-1">
                {uses.map((u, i) => <li key={i}><Link className="underline underline-offset-4" to={u.to}>{u.label}</Link></li>)}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

export function AdminMedia() {
  const [media, setMedia] = useState<Media[]>()
  const [query, setQuery] = useState('')
  const [artist, setArtist] = useState('')
  const [unused, setUnused] = useState(false)
  const [open, setOpen] = useState<Media>()
  const uses = useList(loadUses)
  const artists = useList(loadArtists) ?? []

  useEffect(() => {
    adminApi.listMedia().then(setMedia).catch((error) => {
      notifyError(error)
      setMedia([])
    })
  }, [])

  // Avec un artiste choisi, les nouvelles images lui sont rattachées.
  const { uploading, upload } = useUpload(artist, (added) => {
    setMedia((list) => [...added, ...(list ?? [])])
    notify(`${added.length} image${added.length > 1 ? 's' : ''} ajoutée${added.length > 1 ? 's' : ''}`)
  })
  const used = useMemo(() => new Set(uses?.map((u) => u.id)), [uses])
  const shown = (media ?? []).filter((m) => matches(m, query, artist) && (!unused || !used.has(m.id)))

  return (
    <DropZone onFiles={upload} className="min-h-[70vh]">
      <PageHead title="Images"><UploadButton uploading={uploading} onFiles={upload} /></PageHead>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <SearchInput value={query} onChange={setQuery} />
        <Select aria-label="Filtrer par artiste" className="max-w-full" value={artist} onChange={(e) => setArtist(e.target.value)}>
          <option value="">Tous les artistes ({media?.length ?? 0})</option>
          {artistsOf(media ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} ({media!.filter((m) => m.artist_id === a.id).length})</option>)}
        </Select>
        <label className="flex h-10 items-center gap-2 px-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-black" disabled={!uses} checked={unused} onChange={(e) => setUnused(e.target.checked)} />
          Non utilisées
        </label>
      </div>
      {!media ? <Waiting /> : !shown.length ? <Nothing>{media.length ? 'Aucun résultat.' : 'Aucune image. Déposez-en ici pour commencer.'}</Nothing> : (
        <div className="grid grid-cols-3 md:grid-cols-5 xl:grid-cols-6 gap-3">
          {shown.map((m) => (
            <button key={m.id} type="button" aria-label={m.alt || m.filename} title={m.alt ?? undefined} onClick={() => setOpen(m)} className="aspect-square overflow-hidden rounded bg-muted">
              <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover transition-opacity hover:opacity-80" />
            </button>
          ))}
        </div>
      )}
      {open && (
        <Details
          key={open.id} media={open} uses={uses?.filter((u) => u.id === open.id)} artists={artists} onClose={() => setOpen(undefined)}
          onChange={(next) => setMedia((list) => list?.map((m) => (m.id === next.id ? next : m)))}
          onDelete={() => {
            setMedia((list) => list?.filter((m) => m.id !== open.id))
            setOpen(undefined)
          }}
        />
      )}
    </DropZone>
  )
}
