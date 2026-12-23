import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Images } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Collection } from '@/components/admin/Collection'
import { useUnsaved } from '@/components/admin/Confirm'
import { SaveBar } from '@/components/admin/Editor'
import { ImageField } from '@/components/admin/ImageField'
import { ArtistSelect, WorkMain, WorkSide, workPayload, workTabs, workValues } from '@/components/admin/WorkFields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { notify, notifyError } from '@/components/ui/toaster'
import { sorted, useList } from '@/hooks/useList'
import { workWarning } from '@/lib/adminChecks'
import type { ArtistWithPortrait, Media } from '@/types'

const api = {
  list: () => adminApi.listArtworks(),
  create: adminApi.createArtwork,
  update: adminApi.updateArtwork,
  remove: adminApi.deleteArtwork,
  toggle: adminApi.toggleArtworkPublish,
}
const loadArtists = sorted(() => adminApi.listArtists())

export function AdminArtworks() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const artists = useList(loadArtists) ?? []
  if (id === 'plusieurs') return <Batch artists={artists} />

  return (
    <Collection
      title="Œuvres" path="/admin/oeuvres" tabs={workTabs} api={api}
      words={{ create: 'Nouvelle œuvre', remove: 'Supprimer cette œuvre', empty: 'Aucune œuvre pour le moment.' }}
      removeText="Cette action est définitive. Ses images restent dans la bibliothèque."
      actions={<Button asChild variant="outline"><Link to={`/admin/oeuvres/plusieurs${params.toString() && `?${params}`}`}><Images />Ajouter plusieurs</Link></Button>}
      name={(w) => w.title}
      detail={(w) => [w.artist_name, w.year].filter(Boolean).join(', ')}
      image={(w) => w.media?.[0]}
      href={(w) => `/artistes/${w.artist_slug}/oeuvres/${w.slug}`}
      warning={(w) => workWarning(w, artists)}
      artists={artists} artistOf={(w) => w.artist_id}
      toValues={workValues} toPayload={workPayload}
      main={(v, set) => <WorkMain v={v} set={set} artists={artists} mediumExample="Huile sur toile" />}
      side={(v, set) => <WorkSide v={v} set={set} />}
    />
  )
}

/** Une œuvre par image, pour un même artiste. */
function Batch({ artists }: { artists: ArtistWithPortrait[] }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [artist, setArtist] = useState(params.get('artiste') ?? '')
  const [media, setMedia] = useState<Media[]>([])
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [published, setPublished] = useState(false)
  const [busy, setBusy] = useState(false)
  const leaving = useUnsaved(media.length > 0)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !media.length) return
    setBusy(true)
    try {
      for (const item of media) {
        await adminApi.createArtwork({ artist_id: artist, title: titles[item.id].trim(), published, media_ids: [item.id] })
        // Retirée au fur et à mesure : après une erreur, on reprend sans doublon.
        setMedia((list) => list.filter((m) => m.id !== item.id))
      }
      notify(`${media.length} œuvre${media.length > 1 ? 's' : ''} ajoutée${media.length > 1 ? 's' : ''}`)
      leaving.current = true
      navigate(`/admin/oeuvres?artiste=${artist}`)
    } catch (error) {
      notifyError(error)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <SaveBar busy={busy} dirty={media.length > 0}>
        <Link to="/admin/oeuvres" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />Œuvres
        </Link>
        <h1 className="truncate font-semibold">Ajouter plusieurs œuvres</h1>
      </SaveBar>
      <div className="max-w-2xl space-y-8">
        <p className="text-muted-foreground">Chaque image devient une œuvre. Vous pourrez compléter la technique et les dimensions ensuite.</p>
        <ArtistSelect artists={artists} value={artist} onChange={setArtist} />
        {artist && <ImageField multiple label="Images" value={media} artistId={artist} onChange={setMedia} />}
        {media.length > 0 && (
          <>
            <ul className="space-y-3">
              {media.map((m) => (
                <li key={m.id} className="flex items-center gap-4">
                  <img src={m.url} alt="" className="h-14 w-14 rounded object-cover" />
                  <Input
                    required aria-label="Titre" placeholder="Titre" value={titles[m.id] ?? ''}
                    onChange={(e) => setTitles({ ...titles, [m.id]: e.target.value })}
                  />
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={published} onCheckedChange={setPublished} aria-label="Mettre en ligne tout de suite" />
              Mettre en ligne tout de suite
            </label>
          </>
        )}
      </div>
    </form>
  )
}
