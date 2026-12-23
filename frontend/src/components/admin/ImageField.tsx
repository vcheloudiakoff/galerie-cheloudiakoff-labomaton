import { useEffect, useId, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { ArrowLeft, Check, ImagePlus, Upload, X } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { notifyError } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'
import type { Media } from '@/types'
import { Nothing, plain, SearchInput, Select, Waiting } from './ui'

/** Envoie des images une à une. Celles déjà envoyées sont gardées si une suivante échoue. */
export function useUpload(artistId: string | undefined, onUploaded: (media: Media[]) => void) {
  const [uploading, setUploading] = useState(false)
  const upload = async (list: FileList | File[] | null) => {
    const files = Array.from(list ?? []).filter((file) => file.type.startsWith('image/'))
    if (!files.length || uploading) return
    setUploading(true)
    const done: Media[] = []
    try {
      for (const file of files) done.push(await adminApi.uploadMedia(file, undefined, undefined, undefined, artistId || undefined))
    } catch (error) {
      notifyError(error)
    } finally {
      setUploading(false)
      if (done.length) onUploaded(done)
    }
  }
  return { uploading, upload }
}

/** Zone où l'on peut déposer des images. */
export function DropZone({ onFiles, className, children }: { onFiles: (files: FileList) => void; className?: string; children: ReactNode }) {
  const [over, setOver] = useState(false)
  const isFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files')
  return (
    <div
      className={cn(over && 'rounded-md outline-dashed outline-2 outline-offset-4 outline-foreground', className)}
      onDragOver={(event) => {
        if (!isFiles(event)) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node) && setOver(false)}
      onDrop={(event) => {
        if (!isFiles(event)) return
        event.preventDefault()
        setOver(false)
        onFiles(event.dataTransfer.files)
      }}
    >
      {children}
    </div>
  )
}

export function UploadButton({ uploading, onFiles, multiple = true, variant }: {
  uploading: boolean
  onFiles: (files: FileList | null) => void
  multiple?: boolean
  variant?: 'outline'
}) {
  const id = useId()
  return (
    <>
      <input
        id={id} type="file" accept="image/*" multiple={multiple} className="peer sr-only" disabled={uploading}
        onChange={(event) => {
          onFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <Button asChild variant={variant} className="cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2">
        <label htmlFor={id}><Upload />{uploading ? 'Envoi…' : 'Importer'}</label>
      </Button>
    </>
  )
}

export const artistsOf = (media: Media[]) =>
  [...new Map(media.filter((m) => m.artist_id && m.artist_name).map((m) => [m.artist_id!, m.artist_name!]))]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))

export const matches = (media: Media, query: string, artistId: string) =>
  (!artistId || media.artist_id === artistId) &&
  plain(`${media.alt ?? ''} ${media.artist_name ?? ''} ${media.filename}`).includes(plain(query.trim()))

function Library({ value, multiple, artistId, onClose, onDone }: {
  value: Media[]
  multiple?: boolean
  artistId?: string
  onClose: () => void
  onDone: (media: Media[]) => void
}) {
  const [media, setMedia] = useState<Media[]>()
  const [picked, setPicked] = useState(value)
  const [query, setQuery] = useState('')
  const [artist, setArtist] = useState('')

  useEffect(() => {
    adminApi.listMedia().then((list) => {
      setMedia(list)
      if (artistId && list.some((m) => m.artist_id === artistId)) setArtist(artistId)
    }).catch((error) => {
      notifyError(error)
      setMedia([])
    })
  }, [artistId])

  const pick = (items: Media[]) => (multiple ? setPicked((list) => [...list, ...items]) : onDone(items.slice(0, 1)))
  const { uploading, upload } = useUpload(artistId, (added) => {
    setMedia((list) => [...added, ...(list ?? [])])
    pick(added)
  })
  const toggle = (item: Media) =>
    picked.some((m) => m.id === item.id) && multiple ? setPicked(picked.filter((m) => m.id !== item.id)) : pick([item])

  const artists = useMemo(() => artistsOf(media ?? []), [media])
  const shown = (media ?? []).filter((m) => matches(m, query, artist))

  return (
    <Dialog
      title={multiple ? 'Choisir des images' : 'Choisir une image'} onClose={onClose} className="sm:h-[85vh]"
      footer={multiple && <Button onClick={() => onDone(picked)}>Valider ({picked.length})</Button>}
    >
      <DropZone onFiles={upload} className="min-h-full">
        <div className="flex flex-wrap gap-2 mb-5">
          <SearchInput value={query} onChange={setQuery} />
          <Select aria-label="Filtrer par artiste" value={artist} onChange={(e) => setArtist(e.target.value)}>
            <option value="">Tous les artistes</option>
            {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <UploadButton uploading={uploading} onFiles={upload} multiple={multiple} variant="outline" />
        </div>
        {!media ? <Waiting /> : !shown.length ? <Nothing>Aucune image. Importez-en ou déposez-les ici.</Nothing> : (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {shown.map((m) => {
              const rank = picked.findIndex((p) => p.id === m.id)
              return (
                <button
                  key={m.id} type="button" aria-pressed={rank >= 0} aria-label={m.alt || m.filename} onClick={() => toggle(m)}
                  className={cn('relative aspect-square bg-muted rounded overflow-hidden', rank >= 0 && 'ring-2 ring-foreground ring-offset-2')}
                >
                  <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {rank >= 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-xs font-medium text-background">
                      {multiple ? rank + 1 : <Check className="h-3.5 w-3.5" />}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </DropZone>
    </Dialog>
  )
}

/** Une ou plusieurs images, à choisir dans la bibliothèque ou à déposer directement. */
export function ImageField({ label, value, onChange, multiple, artistId }: {
  label: string
  value: Media[]
  onChange: (media: Media[]) => void
  multiple?: boolean
  /** Les images envoyées ici lui sont rattachées. */
  artistId?: string
}) {
  const [open, setOpen] = useState(false)
  const { uploading, upload } = useUpload(artistId, (added) => onChange(multiple ? [...value, ...added] : added.slice(-1)))
  const swap = (i: number) => onChange(value.map((m, j) => (j === i - 1 ? value[i] : j === i ? value[i - 1] : m)))
  const small = 'flex h-8 w-8 items-center justify-center rounded-full bg-background/95 shadow'

  return (
    <div role="group" aria-label={label}>
      <p className="text-sm font-medium mb-1.5">{label}</p>
      <DropZone onFiles={upload}>
        <div className={cn(multiple ? 'grid grid-cols-2 sm:grid-cols-4 gap-3' : 'max-w-xs')}>
          {value.map((m, i) => (
            <div key={m.id} className={cn('relative bg-muted rounded-md overflow-hidden', multiple ? 'aspect-square' : 'aspect-[4/3]')}>
              <button type="button" className="h-full w-full" aria-label="Changer d'image" onClick={() => setOpen(true)}>
                <img src={m.url} alt={m.alt ?? ''} className="h-full w-full object-contain" />
              </button>
              <button type="button" className={cn(small, 'absolute right-1.5 top-1.5')} aria-label="Retirer l'image" onClick={() => onChange(value.filter((x) => x.id !== m.id))}>
                <X className="h-4 w-4" />
              </button>
              {multiple && value.length > 1 && (i === 0 ? (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-foreground px-2.5 py-1 text-xs text-background">Principale</span>
              ) : (
                <button type="button" className={cn(small, 'absolute left-1.5 top-1.5')} aria-label="Avancer l'image" title="Avancer" onClick={() => swap(i)}>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ))}
            </div>
          ))}
          {(multiple || !value.length) && (
            <button
              type="button" disabled={uploading} onClick={() => setOpen(true)}
              className={cn(
                'flex w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-foreground/25 p-3 text-sm text-muted-foreground hover:border-foreground hover:text-foreground',
                multiple ? 'aspect-square' : 'aspect-[4/3]'
              )}
            >
              <ImagePlus className="h-6 w-6" strokeWidth={1.5} />
              {uploading ? 'Envoi…' : 'Ajouter ou déposer'}
            </button>
          )}
        </div>
      </DropZone>
      {open && (
        <Library
          value={value} multiple={multiple} artistId={artistId} onClose={() => setOpen(false)}
          onDone={(media) => {
            onChange(media)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}
