import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ImagePlus, RotateCw } from 'lucide-react'
import { publicApi } from '@/api/client'
import { CartLink } from '@/components/lab/CartLink'
import { Quantity } from '@/components/lab/Quantity'
import { Scene } from '@/components/lab/Scene'
import { WallSetup } from '@/components/lab/WallSetup'
import { LoadError, Loading, Seo } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useLoad } from '@/hooks/useLoad'
import {
  bestFit, centered, cm, cropFor, dpiFor, euros, finishLabels, fitFormats, printSize, quality, unitPrice,
  type FormatFit, type Framing, type LabCatalog, type LabPhoto, type Size,
} from '@/lib/lab'
import { cart } from '@/lib/labCart'
import { cutPicture, openPicture, roomLight, sceneThumbnail, walls, whole, type OwnWall, type Picture, type SceneSpec } from '@/lib/labScene'
import { cn } from '@/lib/utils'
import { detectPlanes, facing, focalFromExif, focalPixels, unproject, type Plane } from '@/lib/wallPlane'

type Loaded = { picture: Picture; size: Size; rotation: number; name: string; upload: Promise<LabPhoto> }

/** Gardé en mémoire tant que l'onglet est ouvert, pour essayer plusieurs tirages sur le même mur. */
let lastWall: OwnWall | null = null

const views = [['close', 'De près'], ['room', 'Au mur'], ['own', 'Mon mur']] as const

function Step({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="border-t pt-5 pb-6 min-w-0">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center justify-between gap-4 mb-3" aria-hidden={!aside}>
        <span className="font-medium">{title}</span>
        {aside}
      </div>
      {children}
    </fieldset>
  )
}

const pixels = (n: number) => n.toLocaleString('fr-FR')

const choice = (selected: boolean) =>
  cn(
    'border rounded-md text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
    selected ? 'border-foreground ring-1 ring-foreground' : 'hover:border-foreground/40'
  )

function Formats({ fits, landscape, selected, onSelect }: {
  fits: FormatFit[]
  landscape: boolean
  selected: string
  onSelect: (id: string) => void
}) {
  const groups = [
    { title: 'Votre photo entière', list: fits.filter((f) => f.kept >= 0.98) },
    { title: 'Avec recadrage', list: fits.filter((f) => f.kept < 0.98) },
  ].filter((group) => group.list.length)
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="text-sm text-muted-foreground mb-2">{group.title}</p>
          <div className="grid grid-cols-3 gap-2">
            {group.list.map(({ format, available }) => {
              const print = printSize(format, landscape)
              return (
                <button
                  key={format.id}
                  type="button"
                  disabled={!available}
                  aria-pressed={format.id === selected}
                  title={available ? undefined : 'Votre photo est trop petite pour ce format'}
                  onClick={() => onSelect(format.id)}
                  className={cn(choice(format.id === selected), 'px-2 py-2.5 text-center text-sm tabular-nums')}
                >
                  {cm(print.width)} × {cm(print.height)}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function Studio({ catalog }: { catalog: LabCatalog }) {
  const { settings, papers, frames } = catalog
  const [photo, setPhoto] = useState<Loaded | null>(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [formatId, setFormatId] = useState(catalog.formats[0].id)
  const [paperId, setPaperId] = useState(papers[0].id)
  const [frameId, setFrameId] = useState<string | null>(frames[0]?.id ?? null)
  const [mat, setMat] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [framing, setFraming] = useState<Framing>(centered)
  const [view, setView] = useState<SceneSpec['view']>('close')
  const [wall, setWall] = useState(walls[0].color)
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const [own, setOwn] = useState<OwnWall | null>(lastWall)
  const [measuring, setMeasuring] = useState<{ picture: HTMLCanvasElement; planes: Plane[]; found: boolean } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const wallInput = useRef<HTMLInputElement>(null)

  const format = catalog.formats.find((f) => f.id === formatId)!
  const paper = papers.find((p) => p.id === paperId)!
  const frame = frames.find((f) => f.id === frameId) ?? null
  const withMat = mat && !!frame

  // Le tirage suit toujours le sens de la photo.
  const landscape = !!photo && photo.size.width > photo.size.height
  const print = useMemo(() => printSize(format, landscape), [format, landscape])
  const size = photo?.size ?? print
  const fits = photo ? fitFormats(catalog, photo.size, landscape) : []
  const next = fits.find((f) => !f.available)
  const needed = (mm: number) => Math.ceil((mm / 25.4) * settings.min_dpi / 10) * 10
  // On ne laisse pas zoomer au-delà de ce que la photo supporte à l'impression.
  const maxZoom = photo
    ? Math.min(4, Math.max(1, dpiFor(size, print, cropFor(size, print, centered)) / settings.min_dpi))
    : 1
  const crop = useMemo(() => cropFor(size, print, framing), [size, print, framing])
  const dpi = dpiFor(size, print, crop)
  const sharpness = quality(dpi)
  const unit = unitPrice(settings, format, paper, frame, withMat)

  const spec = useMemo<SceneSpec>(
    () => ({
      picture: photo?.picture ?? null,
      crop, print, frame, wall, view, own,
      mat: withMat ? settings.mat_mm : 0,
      finish: paper.finish,
    }),
    [photo, crop, print, frame, wall, view, own, withMat, settings.mat_mm, paper.finish]
  )

  // Tout changement du tirage rend le bouton à nouveau disponible.
  useEffect(() => setAdded(false), [photo, crop, print, frame, withMat, paper, quantity])
  useEffect(() => {
    lastWall = own
  }, [own])

  const chooseFormat = (id: string) => {
    setFormatId(id)
    setFraming(centered)
  }

  const choosePhoto = async (file?: File) => {
    if (!file) return
    setError(null)
    setOpening(true)
    try {
      const { picture, size } = await openPicture(file)
      const best = bestFit(fitFormats(catalog, size, size.width > size.height))
      if (!best) {
        setError("Cette photo est trop petite pour être imprimée. Essayez avec le fichier d'origine plutôt qu'une capture ou une image reçue par messagerie.")
        return
      }
      // L'envoi démarre tout de suite, pendant que le client choisit son format.
      const upload = publicApi.uploadLabPhoto(file)
      upload.catch(() => {})
      setPhoto({ picture, size, rotation: 0, name: file.name, upload })
      chooseFormat(best.format.id)
    } catch {
      setError("Ce fichier n'a pas pu être ouvert. Utilisez une photo JPEG, PNG ou WebP.")
    } finally {
      setOpening(false)
      if (input.current) input.current.value = ''
    }
  }

  // La photo du mur reste sur l'appareil du client : elle n'est jamais envoyée.
  const chooseWall = async (file?: File) => {
    if (!file) return
    setError(null)
    try {
      const [{ picture }, mm35] = await Promise.all([openPicture(file), focalFromExif(file)])
      const focal = focalPixels(picture, mm35)
      const planes = detectPlanes(picture, focal)
      setMeasuring({ picture, planes: planes.length ? planes : [facing(focal)], found: planes.length > 0 })
    } catch {
      setError("Cette photo de mur n'a pas pu être ouverte. Utilisez une image JPEG, PNG ou WebP.")
    } finally {
      if (wallInput.current) wallInput.current.value = ''
    }
  }

  const moveOnWall = (dx: number, dy: number) =>
    setOwn((w) => {
      if (!w) return w
      const x = Math.min(1, Math.max(0, w.position.x + dx))
      const y = Math.min(1, Math.max(0, w.position.y + dy))
      // Un mur vu très en biais s'arrête avant le bord de la photo.
      return unproject(w.plane, w.picture, { x: x * w.picture.width, y: y * w.picture.height })
        ? { ...w, position: { x, y } }
        : w
    })

  const rotate = () => {
    if (!photo) return
    setPhoto({
      ...photo,
      picture: cutPicture(photo.picture, 90, whole),
      size: { width: photo.size.height, height: photo.size.width },
      rotation: (photo.rotation + 90) % 360,
    })
    setFraming(centered)
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    choosePhoto(event.dataTransfer.files[0])
  }

  const zoomBy = (factor: number) =>
    setFraming((f) => ({ ...f, zoom: Math.min(maxZoom, Math.max(1, f.zoom * factor)) }))

  const move = (dx: number, dy: number) =>
    setFraming((f) => {
      // On repart du cadrage réel pour que la photo réponde tout de suite en revenant d'un bord.
      const c = cropFor(size, print, f)
      const next = cropFor(size, print, { ...f, cx: c.x + c.w / 2 - dx * c.w, cy: c.y + c.h / 2 - dy * c.h })
      return { ...f, cx: next.x + next.w / 2, cy: next.y + next.h / 2 }
    })

  const addToCart = async () => {
    if (!photo) return
    setAdding(true)
    setError(null)
    try {
      const uploaded = await photo.upload
      cart.add({
        photoId: uploaded.id, filename: photo.name, thumb: sceneThumbnail(spec),
        formatId, landscape, paperId, frameId, mat: withMat, rotation: photo.rotation, crop, quantity,
      })
      setAdded(true)
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "L'envoi a échoué."} Choisissez à nouveau votre photo.`)
      setPhoto(null)
    } finally {
      setAdding(false)
    }
  }

  const outer = 2 * ((withMat ? settings.mat_mm : 0) + (frame?.width_mm ?? 0))
  const description = `Tirage ${cm(print.width)} × ${cm(print.height)} cm, ${frame ? frame.name : 'sans cadre'}`

  return (
    <div className="container py-8 md:py-10">
      <Seo title="Créer un tirage" description="Imprimez et encadrez votre photo à la Galerie Cheloudiakoff." />
      <div className="flex items-baseline justify-between gap-4 mb-6">
        <h1 className="font-serif text-3xl md:text-4xl">Votre tirage</h1>
        <CartLink />
      </div>

      <input
        ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
        aria-label="Votre photo" onChange={(event) => choosePhoto(event.target.files?.[0])}
      />
      <input
        ref={wallInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
        aria-label="Photo de votre mur" onChange={(event) => chooseWall(event.target.files?.[0])}
      />

      <div className="grid lg:grid-cols-[minmax(0,1fr)_24rem] gap-8 lg:gap-12 items-start">
        <div className="lg:sticky lg:top-20">
          {measuring ? (
            <WallSetup
              {...measuring}
              onCancel={() => setMeasuring(null)}
              onDone={(plane, scale) => {
                const { picture } = measuring
                const position = own?.picture === picture ? own.position : { x: 0.5, y: 0.4 }
                setOwn({ picture, plane, scale, position, light: roomLight(picture) })
                setView('own')
                setMeasuring(null)
              }}
            />
          ) : (
          <>
          <div
            className="relative"
            onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
          >
            <Scene
              spec={spec}
              label={!photo || view === 'room' ? description : `${description}. Faites glisser ${view === 'own' ? 'le tirage pour le placer' : 'la photo pour la cadrer'}.`}
              className={view === 'own' && own ? 'max-h-[60vh] lg:max-h-[calc(100vh-16rem)]' : 'h-[42vh] min-h-[300px] lg:h-[calc(100vh-16rem)]'}
              ratio={view === 'own' && own ? own.picture.width / own.picture.height : undefined}
              onMove={!photo || view === 'room' ? undefined : view === 'own' ? moveOnWall : move}
              onZoom={photo && view === 'close' && maxZoom > 1 ? zoomBy : undefined}
            />
            {(!photo || dragging) && (
              <button
                type="button"
                onClick={() => input.current?.click()}
                className={cn(
                  'absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6 text-foreground',
                  dragging && 'bg-white/70'
                )}
              >
                <span className="bg-background rounded-md shadow-sm px-6 py-5 flex flex-col items-center gap-2">
                  <ImagePlus className="h-6 w-6" />
                  <span className="font-medium">{opening ? 'Ouverture…' : 'Choisir une photo'}</span>
                  <span className="text-sm text-muted-foreground">ou déposez-la ici, 60 Mo maximum</span>
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-4">
            <div className="inline-flex border rounded-md p-0.5 text-sm">
              {views.filter(([value]) => photo || value !== 'own').map(([value, label]) => (
                <button
                  key={value} type="button" aria-pressed={view === value} onClick={() => (value === 'own' && !own ? wallInput.current?.click() : setView(value))}
                  className={cn('px-3 py-1.5 rounded', view === value && 'bg-primary text-primary-foreground')}
                >
                  {label}
                </button>
              ))}
            </div>
            {view === 'own' && own ? (
              <>
                {[['Régler le mur', () => setMeasuring({ picture: own.picture, planes: [own.plane], found: true })], ['Changer de mur', () => wallInput.current?.click()]].map(([label, action]) => (
                  <button key={String(label)} type="button" onClick={action as () => void} className="text-sm underline underline-offset-4 hover:no-underline">
                    {String(label)}
                  </button>
                ))}
              </>
            ) : (
            <div className="flex gap-2" role="group" aria-label="Couleur du mur">
              {walls.map(({ name, color }) => (
                <button
                  key={color} type="button" aria-label={`Mur ${name.toLowerCase()}`} aria-pressed={wall === color}
                  onClick={() => setWall(color)} style={{ backgroundColor: color }}
                  className={cn('h-7 w-7 rounded-full border', wall === color && 'ring-1 ring-offset-2 ring-foreground')}
                />
              ))}
            </div>
            )}
            {photo && view === 'close' && maxZoom > 1.02 && (
              <label className="flex items-center gap-3 text-sm flex-1 min-w-[10rem]">
                Zoom
                <input
                  type="range" min={1} max={maxZoom} step={0.01} value={Math.min(framing.zoom, maxZoom)}
                  onChange={(event) => setFraming((f) => ({ ...f, zoom: Number(event.target.value) }))}
                  className="w-full accent-foreground"
                />
              </label>
            )}
            {photo && (
              <button type="button" onClick={() => input.current?.click()} className="text-sm underline underline-offset-4 hover:no-underline">
                Changer de photo
              </button>
            )}
          </div>
          {photo && view !== 'close' && (
            <p className="text-sm text-muted-foreground mt-3">
              {view === 'own'
                ? 'Faites glisser le tirage pour le placer. La photo de votre mur reste sur votre appareil.'
                : 'Pour le voir chez vous, choisissez « Mon mur » et prenez votre mur en photo.'}
            </p>
          )}
          </>
          )}
          {error && <p role="alert" className="text-sm text-destructive mt-4">{error}</p>}
        </div>

        <div>
          {photo ? (
            <>
              <Step
                title="Format, en cm"
                aside={
                  <button type="button" className="inline-flex items-center gap-2 text-sm underline underline-offset-4 hover:no-underline" onClick={rotate}>
                    <RotateCw className="h-4 w-4" />
                    Pivoter la photo
                  </button>
                }
              >
                <Formats fits={fits} landscape={landscape} selected={formatId} onSelect={(id) => chooseFormat(id)} />
                <p className="flex items-center gap-2 text-sm mt-4" role="status">
                  <span className="flex gap-1" aria-hidden>
                    {[1, 2, 3].map((n) => (
                      <span key={n} className={cn('h-1.5 w-5 rounded-full', n <= sharpness.level ? 'bg-foreground' : 'bg-border')} />
                    ))}
                  </span>
                  {sharpness.label}
                </p>
                {fits.some((f) => !f.available) && (
                  <p className="text-sm text-muted-foreground mt-2">
                    Votre photo fait {pixels(photo.size.width)} × {pixels(photo.size.height)} pixels : les formats grisés seraient flous.
                    {next && ` Pour un ${cm(printSize(next.format, landscape).width)} × ${cm(printSize(next.format, landscape).height)} cm, il faudrait au moins ${pixels(needed(printSize(next.format, landscape).width))} × ${pixels(needed(printSize(next.format, landscape).height))} pixels.`}
                    {' '}Avez-vous le fichier d'origine ?
                  </p>
                )}
              </Step>

              <Step title="Papier">
                <div className="space-y-2">
                  {papers.map((p) => (
                    <button
                      key={p.id} type="button" aria-pressed={p.id === paperId} onClick={() => setPaperId(p.id)}
                      className={cn(choice(p.id === paperId), 'w-full px-4 py-3')}
                    >
                      <span className="flex justify-between gap-3 text-sm">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-muted-foreground shrink-0">{finishLabels[p.finish]}</span>
                      </span>
                      {p.description && <span className="block text-sm text-muted-foreground mt-0.5">{p.description}</span>}
                    </button>
                  ))}
                </div>
              </Step>

              <Step title="Cadre">
                <div className="grid grid-cols-2 gap-2">
                  {[null, ...frames].map((f) => (
                    <button
                      key={f?.id ?? 'aucun'} type="button" aria-pressed={(f?.id ?? null) === frameId}
                      onClick={() => setFrameId(f?.id ?? null)}
                      className={cn(choice((f?.id ?? null) === frameId), 'flex items-center gap-3 p-2.5 text-sm leading-tight')}
                    >
                      <span
                        className="h-9 w-9 shrink-0 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.12)]"
                        style={f ? { border: `${Math.max(3, f.width_mm / 2.5)}px solid ${f.color}` } : undefined}
                      />
                      {f?.name ?? 'Sans cadre'}
                    </button>
                  ))}
                </div>
                {frame && settings.mat_mm > 0 && (
                  <label className="flex items-center justify-between gap-4 mt-4 text-sm">
                    <span>
                      Passe-partout blanc
                      <span className="block text-muted-foreground">Une marge de {cm(settings.mat_mm)} cm autour de la photo.</span>
                    </span>
                    <Switch checked={mat} onCheckedChange={setMat} aria-label="Passe-partout blanc" />
                  </label>
                )}
                {frame && (
                  <p className="text-sm text-muted-foreground mt-4">
                    Dimensions avec cadre : {cm(Math.round(print.width + outer))} × {cm(Math.round(print.height + outer))} cm
                  </p>
                )}
              </Step>

              <div className="border-t pt-5 bg-background sticky bottom-0 pb-4">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <Quantity value={quantity} onChange={setQuantity} />
                  <p className="text-right">
                    <span className="block text-2xl tabular-nums">{euros(unit * quantity)}</span>
                    {quantity > 1 && <span className="text-sm text-muted-foreground">{euros(unit)} l'unité</span>}
                  </p>
                </div>
                {added ? (
                  <>
                    <Button size="lg" className="w-full" asChild>
                      <Link to="/labomaton/panier">Ajouté : voir le panier</Link>
                    </Button>
                    <p className="text-sm text-muted-foreground mt-3" role="status">
                      Changez de format, de cadre ou de photo pour ajouter un autre tirage.
                    </p>
                  </>
                ) : (
                  <Button size="lg" className="w-full" disabled={adding} onClick={addToCart}>
                    {adding ? 'Envoi de la photo…' : 'Ajouter au panier'}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="border-t pt-6 space-y-4 text-muted-foreground">
              <p>Choisissez une photo : nous vous proposons les formats qui lui conviennent, puis vous choisissez le papier et le cadre.</p>
              <p>Pour un beau résultat, prenez le fichier d'origine de votre appareil ou de votre téléphone. Les images reçues par messagerie sont souvent trop compressées.</p>
              <Button onClick={() => input.current?.click()} disabled={opening}>{opening ? 'Ouverture…' : 'Choisir une photo'}</Button>
              <p>
                <Link to="/labomaton/comment-ca-marche" className="text-foreground underline underline-offset-4 hover:no-underline">Comment ça marche ?</Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function LabStudio() {
  const { data, loading, retry } = useLoad(publicApi.getLabCatalog)
  if (loading) return <Loading />
  if (!data) return <LoadError onRetry={retry} />
  if (!data.open) return <Navigate to="/labomaton" replace />
  return <Studio catalog={data} />
}
