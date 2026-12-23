import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { publicApi } from '@/api/client'
import { LoadError, Loading, Seo } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useLoad } from '@/hooks/useLoad'
import { useGallery } from '@/lib/gallery'
import { centered, cm, cropFor, euros, shippingFor, unitPrice, type LabCatalog } from '@/lib/lab'
import { loadPicture, walls, type Picture } from '@/lib/labScene'
import { drawStory, phase, type Story } from '@/lib/labStory'
import { cn } from '@/lib/utils'

type Delivery = Story['delivery']

const STEPS = ['Photo', 'Format', 'Cadre', 'Mur', 'Commande', 'Impression', 'Emballage', 'Livraison']
const LAST = STEPS.length - 1
/** Défilement en plus avant la première étape et après la dernière, en parts d'étape. */
const HOLD = 0.3
/** Le texte change dès que l'animation de l'étape commence. */
const stepAt = (p: number) => Math.min(LAST, Math.max(0, Math.floor(p + 0.72)))

function Choice({ selected, onClick, children, label }: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  label?: string
}) {
  return (
    <button
      type="button" aria-pressed={selected} aria-label={label} title={label} onClick={onClick}
      className={cn('rounded-md border px-3 py-2 text-sm transition-colors', selected ? 'border-foreground ring-1 ring-foreground' : 'hover:border-foreground/40')}
    >
      {children}
    </button>
  )
}

function Guide({ catalog, picture, logo }: { catalog: LabCatalog; picture: Picture | null; logo: Picture | null }) {
  const { settings, papers, frames } = catalog
  const gallery = useGallery()
  const photo = picture ?? { width: 3, height: 4 }

  // Trois tailles, du petit au grand, parmi les formats qui recadrent peu la photo d'exemple.
  const formats = useMemo(() => {
    const kept = (f: LabCatalog['formats'][number]) => {
      const crop = cropFor(photo, { width: f.width_mm, height: f.height_mm }, centered)
      return crop.w * crop.h
    }
    const close = catalog.formats.filter((f) => kept(f) > 0.85)
    const list = close.length ? close : catalog.formats
    return [...new Set([list[0], list[Math.floor(list.length / 2)], list[list.length - 1]])]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, photo.width, photo.height])

  const [formatId, setFormatId] = useState<string | null>(null)
  const [frameId, setFrameId] = useState<string | null>((frames.find((f) => f.material === 'wood') ?? frames[0])?.id ?? null)
  const [mat, setMat] = useState(true)
  const [wall, setWall] = useState(walls[0].color)
  const [delivery, setDelivery] = useState<Delivery>('shipping')
  const [active, setActive] = useState(0)

  const format = formats.find((f) => f.id === formatId) ?? formats[Math.floor(formats.length / 2)]
  const frame = frames.find((f) => f.id === frameId) ?? null
  const paper = papers[0]
  const price = unitPrice(settings, format, paper, frame, mat)
  const shipping = shippingFor(settings, delivery, !!frame)

  const story = useMemo<Story>(() => {
    const print = { width: format.width_mm, height: format.height_mm }
    return {
      picture, logo, print, frame, wall, delivery,
      crop: cropFor(photo, print, centered),
      mat: frame && mat ? settings.mat_mm : 0,
      finish: paper.finish,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture, logo, format, frame, wall, delivery, mat, settings.mat_mm, paper.finish])

  const canvas = useRef<HTMLCanvasElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const pinned = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const latest = useRef(story)
  latest.current = story
  const repaint = useRef(() => {})

  /** Où commence le défilement de l'histoire dans la page, et sa longueur. */
  const scrollRange = () => {
    const box = track.current!.getBoundingClientRect()
    const top = parseFloat(getComputedStyle(pinned.current!).top) || 0
    return { start: box.top + window.scrollY - top, travel: Math.max(1, box.height - pinned.current!.offsetHeight) }
  }
  const goTo = (step: number) => {
    const { start, travel } = scrollRange()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: start + ((step + HOLD) / (LAST + 2 * HOLD)) * travel, behavior: still ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let shown = -1
    let frameId = 0

    const target = () => {
      const { travel, start } = scrollRange()
      return ((window.scrollY - start) / travel) * (LAST + 2 * HOLD) - HOLD
    }
    const paint = () => {
      const element = canvas.current
      const ctx = element?.getContext('2d')
      if (!element || !ctx || !element.clientWidth) return
      const density = Math.min(2, window.devicePixelRatio || 1)
      const [W, H] = [element.clientWidth, element.clientHeight]
      const [width, height] = [Math.round(W * density), Math.round(H * density)]
      if (element.width !== width || element.height !== height) {
        element.width = width
        element.height = height
      }
      ctx.setTransform(density, 0, 0, density, 0, 0)
      drawStory(ctx, W, H, shown, latest.current)
      const visible = phase(shown, 4) * (1 - Math.min(1, phase(shown, 5) * 4))
      card.current!.style.opacity = String(visible)
      card.current!.style.transform = `translateY(${(1 - visible) * 40}px)`
    }
    // La scène rattrape le défilement en douceur, même avec une molette à crans.
    const tick = () => {
      const goal = still ? stepAt(target()) : Math.min(LAST, Math.max(0, target()))
      const next = shown < 0 || still || Math.abs(goal - shown) < 0.002 ? goal : shown + (goal - shown) * 0.2
      setActive(stepAt(goal))
      frameId = 0
      if (next !== shown) {
        shown = next
        paint()
        frameId = requestAnimationFrame(tick)
      }
    }
    const wake = () => {
      if (!frameId) frameId = requestAnimationFrame(tick)
    }
    repaint.current = () => {
      if (shown >= 0) paint()
    }
    const observer = new ResizeObserver(() => {
      repaint.current()
      wake()
    })
    observer.observe(canvas.current!)
    window.addEventListener('scroll', wake, { passive: true })
    wake()
    return () => {
      cancelAnimationFrame(frameId)
      observer.disconnect()
      window.removeEventListener('scroll', wake)
    }
  }, [])

  useEffect(() => repaint.current(), [story])

  const content: { title: string; text: string; controls?: ReactNode }[] = [
    {
      title: 'Choisissez votre photo',
      text: "Depuis votre téléphone ou votre ordinateur. Prenez le fichier d'origine : c'est lui qui donne le plus beau tirage.",
    },
    {
      title: 'Trouvez le bon format',
      text: 'Nous vous proposons les formats qui conviennent à votre photo, et écartons ceux où elle serait floue. Vous ajustez le cadrage du bout du doigt.',
      controls: formats.map((f) => (
        <Choice key={f.id} selected={f.id === format.id} onClick={() => setFormatId(f.id)}>
          {cm(f.width_mm)} × {cm(f.height_mm)}
        </Choice>
      )),
    },
    {
      title: 'Encadrez-la',
      text: 'Bois ou aluminium, avec ou sans passe-partout. Ou sans cadre du tout, si vous avez déjà le vôtre.',
      controls: (
        <>
          {frames.map((f) => (
            <Choice key={f.id} label={f.name} selected={f.id === frame?.id} onClick={() => setFrameId(f.id)}>
              <span className="block h-7 w-7 bg-white" style={{ border: `${Math.max(3, f.width_mm / 3)}px solid ${f.color}` }} />
            </Choice>
          ))}
          <Choice selected={!frame} onClick={() => setFrameId(null)}>Sans cadre</Choice>
          {frame && settings.mat_mm > 0 && (
            <label className="flex w-full items-center gap-3 text-sm mt-1">
              <Switch checked={mat} onCheckedChange={setMat} aria-label="Passe-partout" />
              Passe-partout
            </label>
          )}
        </>
      ),
    },
    {
      title: 'Essayez-la au mur',
      text: "Voyez-la à sa taille réelle dans une pièce. Vous pouvez même photographier votre propre mur : le cadre s'y pose dans la bonne perspective.",
      controls: walls.map(({ name, color }) => (
        <button
          key={color} type="button" aria-label={`Mur ${name.toLowerCase()}`} aria-pressed={wall === color}
          onClick={() => setWall(color)} style={{ backgroundColor: color }}
          className={cn('h-10 w-10 rounded-full border', wall === color && 'ring-1 ring-offset-2 ring-foreground')}
        />
      )),
    },
    {
      title: 'Commandez',
      text: 'Ajoutez autant de tirages que vous voulez, puis envoyez votre demande. Vous ne payez rien à cette étape : la galerie vérifie vos photos et vous contacte pour confirmer.',
      controls: ([['shipping', 'Livraison en France'], ['pickup', 'Retrait à la galerie']] as const).map(([value, label]) => (
        <Choice key={value} selected={delivery === value} onClick={() => setDelivery(value)}>{label}</Choice>
      )),
    },
    {
      title: 'Nous imprimons',
      text: 'Votre photo est imprimée à la galerie, à Belfort, sur le papier que vous avez choisi. Une page de suivi vous dit où en est votre commande.',
    },
    {
      title: 'Nous emballons',
      text: frame ? 'Le tirage est encadré, protégé, puis mis en carton.' : 'Le tirage est protégé, puis emballé.',
    },
    delivery === 'shipping'
      ? { title: 'Elle arrive chez vous', text: "Livraison partout en France. Il ne reste plus qu'à l'accrocher." }
      : { title: 'À retirer à la galerie', text: `Votre commande vous attend au ${gallery.street}, ${gallery.city}. ${[gallery.days, gallery.hours].filter(Boolean).join(', ')}` },
  ]

  return (
    <div className="-mb-12">
      <Seo title="Labomaton, comment ça marche" description="De votre photo au tirage encadré livré chez vous : les étapes de Labomaton." />
      <header className="container py-5 md:py-8 text-center">
        <h1 className="font-serif text-3xl md:text-4xl mb-1 md:mb-2">Comment ça marche</h1>
        <p className="text-muted-foreground">Faites défiler, et essayez au passage.</p>
      </header>

      {/* La scène et le texte restent en place ; seule la hauteur de ce bloc fait avancer l'histoire. */}
      <div ref={track} style={{ height: `calc(100svh - 4rem + ${(LAST + 2 * HOLD) * 55}vh)` }}>
        <div ref={pinned} className="sticky top-16 h-[calc(100svh-4rem)] flex flex-col overflow-hidden bg-background">
          <nav aria-label="Étapes" className="isolate shrink-0 border-y px-3 md:px-8">
            <ol className="flex">
              {STEPS.map((name, i) => (
                <li key={name} className="relative flex-1">
                  {i > 0 && (
                    <span aria-hidden className="pointer-events-none absolute right-1/2 top-[1.3125rem] h-0.5 w-full bg-border">
                      <span className={cn('block h-full origin-left bg-foreground transition-transform duration-300', i > active && 'scale-x-0')} />
                    </span>
                  )}
                  <button
                    type="button" onClick={() => goTo(i)} aria-current={i === active ? 'step' : undefined}
                    aria-label={`Étape ${i + 1} : ${content[i].title}`}
                    className="group relative z-10 flex w-full flex-col items-center gap-1 py-2 text-xs"
                  >
                    <span
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-medium tabular-nums transition-all duration-300',
                        i <= active ? 'border-foreground bg-foreground text-background' : 'border-border bg-background text-muted-foreground group-hover:border-foreground',
                        i === active && 'ring-2 ring-foreground ring-offset-2'
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className={cn('hidden md:block mt-0.5', i === active ? 'font-medium' : 'text-muted-foreground')}>{name}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:grid-rows-[minmax(0,1fr)]">
            <div data-stage className="relative min-h-0 flex-1 overflow-hidden bg-muted md:order-2">
              <canvas
                ref={canvas} role="img" className="absolute inset-0 block h-full w-full"
                aria-label={`Étape ${active + 1} sur ${content.length} : ${content[active].title}`}
              />
              <div
                ref={card} aria-hidden data-testid="guide-total" style={{ opacity: 0 }}
                className="absolute bottom-4 lg:bottom-12 inset-x-0 mx-auto w-[17rem] rounded-md bg-background p-4 lg:p-5 text-sm shadow-xl pointer-events-none"
              >
                <p className="flex justify-between gap-4"><span>Tirage {cm(format.width_mm)} × {cm(format.height_mm)}</span><span>{euros(price)}</span></p>
                <p className="text-muted-foreground truncate">{frame ? frame.name : 'Sans cadre'}</p>
                <p className="flex justify-between gap-4 mt-2"><span>{delivery === 'pickup' ? 'Retrait' : 'Livraison'}</span><span>{shipping ? euros(shipping) : 'Gratuit'}</span></p>
                <p className="flex justify-between gap-4 mt-2 border-t pt-2 font-medium"><span>Total</span><span>{euros(price + shipping)}</span></p>
              </div>
            </div>

            {/* Tous les textes occupent la même place : la mise en page ne bouge pas d'une étape à l'autre. */}
            <div className="grid shrink-0 px-6 py-5 md:order-1 md:[align-content:safe_center] md:overflow-y-auto md:px-10 lg:px-16">
              {content.map((step, i) => (
                <div
                  key={i}
                  className={cn(
                    '[grid-area:1/1] md:self-center',
                    i === active ? 'animate-in fade-in slide-in-from-bottom-3 duration-300' : 'invisible'
                  )}
                >
                  <p className="flex items-baseline gap-2 mb-1 md:mb-3 tabular-nums">
                    <span className="font-serif text-4xl md:text-7xl leading-none">{i + 1}</span>
                    <span className="text-sm text-muted-foreground">sur {content.length}</span>
                  </p>
                  <h2 className="font-serif text-2xl md:text-4xl mb-2 md:mb-4">{step.title}</h2>
                  <p className="text-sm md:text-base text-muted-foreground max-w-md">{step.text}</p>
                  {step.controls && <div className="flex flex-wrap gap-2 mt-4 md:mt-6 max-w-md">{step.controls}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="relative z-20 bg-brand text-white text-center px-6 py-20 md:py-28">
        <h2 className="font-serif text-3xl md:text-5xl mb-8">À vous de jouer</h2>
        <Button size="lg" variant="secondary" asChild>
          {catalog.open
            ? <Link to="/labomaton/creer">Créer mon tirage</Link>
            : <Link to="/labomaton">Être informé de l'ouverture</Link>}
        </Button>
      </section>
    </div>
  )
}

export function LabGuide() {
  const { data, loading, retry } = useLoad(async () => {
    const [catalog, page] = await Promise.all([
      publicApi.getLabCatalog(),
      publicApi.getPage('accueil').catch(() => null),
    ])
    return { catalog, image: page?.hero?.url }
  })
  const [pictures, setPictures] = useState<{ picture: Picture | null; logo: Picture | null }>({ picture: null, logo: null })
  const image = data?.image

  useEffect(() => {
    let stale = false
    const load = (url: string, name: 'picture' | 'logo') =>
      loadPicture(url)
        .then((loaded) => !stale && setPictures((current) => ({ ...current, [name]: loaded })))
        // Sans l'image d'exemple, le mode d'emploi reste lisible.
        .catch(() => {})
    if (image) load(image, 'picture')
    load('/logo-mark.png', 'logo')
    return () => {
      stale = true
    }
  }, [image])

  if (loading) return <Loading />
  if (!data) return <LoadError onRetry={retry} />
  if (!data.catalog.formats.length || !data.catalog.papers.length) return <LoadError onRetry={retry} />
  return <Guide catalog={data.catalog} {...pictures} />
}
