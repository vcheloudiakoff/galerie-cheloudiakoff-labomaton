import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Point } from '@/lib/lab'
import { planeFromQuad, project, quadFor, unproject, wallScale, type Plane } from '@/lib/wallPlane'

const references = [
  { label: 'Feuille A4, grand côté', cm: 29.7 },
  { label: 'Porte intérieure, hauteur', cm: 204 },
  { label: 'Autre objet mesuré', cm: null },
]

/** Quadrillage du mur, en tracés SVG (pixels de la photo). */
function gridPaths(plane: Plane, picture: HTMLCanvasElement): string {
  const { width, height } = picture
  const middle = unproject(plane, picture, { x: width / 2, y: height / 2 }) ?? { x: 0, y: 0 }
  const step = Math.max(width, height) / 12
  const paths: string[] = []
  for (const across of [true, false]) {
    for (let i = -20; i <= 20; i++) {
      let pen = 'M'
      let path = ''
      for (let j = -20; j <= 20; j++) {
        const [u, v] = across ? [j, i] : [i, j]
        const p = project(plane, picture, { x: middle.x + u * step, y: middle.y + v * step })
        if (!p || Math.abs(p.x) > 5 * width || Math.abs(p.y) > 5 * height) {
          pen = 'M'
          continue
        }
        path += `${pen}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
        pen = 'L'
      }
      paths.push(path)
    }
  }
  return paths.join('')
}

/**
 * Prépare une photo de mur en deux étapes : son angle (détecté, corrigeable avec quatre coins),
 * puis son échelle (deux repères sur un objet de taille connue).
 */
export function WallSetup({ picture, planes, found, onDone, onCancel }: {
  picture: HTMLCanvasElement
  /** Orientations possibles, la plus probable d'abord. */
  planes: Plane[]
  found: boolean
  onDone: (plane: Plane, scale: number) => void
  onCancel: () => void
}) {
  const { width, height } = picture
  const canvas = useRef<HTMLCanvasElement>(null)
  const [step, setStep] = useState<'angle' | 'size'>('angle')
  const [choice, setChoice] = useState(0)
  const [plane, setPlane] = useState(planes[0])
  const [quad, setQuad] = useState(() => quadFor(planes[0], picture))
  const [marks, setMarks] = useState<Point[]>([{ x: width / 2, y: height * 0.35 }, { x: width / 2, y: height * 0.65 }])
  const [reference, setReference] = useState(0)
  const [custom, setCustom] = useState('')

  useEffect(() => {
    canvas.current?.getContext('2d')?.drawImage(picture, 0, 0)
  }, [picture])

  const angle = step === 'angle'
  const points = angle ? quad : marks
  const length = references[reference].cm ?? Number(custom.replace(',', '.'))
  const scale = wallScale(plane, picture, marks, length * 10)

  const use = (next: Plane) => {
    setPlane(next)
    setQuad(quadFor(next, picture))
  }

  const place = (index: number, point: Point) => {
    const inside = { x: Math.min(width, Math.max(0, point.x)), y: Math.min(height, Math.max(0, point.y)) }
    const next = points.map((p, i) => (i === index ? inside : p))
    if (!angle) return setMarks(next)
    // Une position impossible (coins croisés, mur vu par la tranche) est ignorée.
    const turned = planeFromQuad(next, picture, plane.f)
    const convex = next.every((p, i) => {
      const [q, r] = [next[(i + 1) % 4], next[(i + 2) % 4]]
      return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 0
    })
    if (!turned || !convex) return
    setQuad(next)
    setPlane(turned)
  }
  const drag = (index: number, event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = canvas.current!.getBoundingClientRect()
    place(index, {
      x: ((event.clientX - box.left) / box.width) * width,
      y: ((event.clientY - box.top) / box.height) * height,
    })
  }

  const outline = angle ? `M${quad.map((p) => `${p.x} ${p.y}`).join('L')}Z` : `M${marks.map((p) => `${p.x} ${p.y}`).join('L')}`

  return (
    <div>
      <div className="bg-muted flex justify-center">
        <div className="relative overflow-hidden">
          <canvas
            ref={canvas} width={width} height={height}
            className="block w-auto max-w-full max-h-[50vh] lg:max-h-[calc(100vh-20rem)]"
          />
          <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden>
            {angle && (
              <>
                <path d={gridPaths(plane, picture)} stroke="#000" strokeOpacity={0.25} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                <path d={gridPaths(plane, picture)} stroke="#fff" strokeOpacity={0.75} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              </>
            )}
            <path d={outline} stroke="#000" strokeOpacity={0.5} strokeWidth={5} vectorEffect="non-scaling-stroke" />
            <path d={outline} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </svg>
          {points.map((point, i) => (
            <button
              key={`${step}-${i}`} type="button" aria-label={`${angle ? 'Coin' : 'Repère'} ${i + 1}`}
              style={{ left: `${(point.x / width) * 100}%`, top: `${(point.y / height) * 100}%` }}
              className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.6)] touch-none cursor-grab active:cursor-grabbing"
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={(event) => drag(i, event)}
              onKeyDown={(event) => {
                const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
                if (!move) return
                event.preventDefault()
                place(i, { x: point.x + move[0] * width * 0.005, y: point.y + move[1] * width * 0.005 })
              }}
            >
              <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.7)]" />
            </button>
          ))}
        </div>
      </div>

      {angle ? (
        <>
          <p className="mt-4 font-medium">1/2. La grille suit-elle votre mur ?</p>
          <p className="text-sm text-muted-foreground mt-1">
            {!found && "Nous n'avons pas trouvé l'angle du mur. "}
            Si ce n'est pas le cas, placez les quatre coins sur un rectangle du mur : un tableau, une fenêtre, une porte.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <Button type="button" onClick={() => setStep('size')}>Oui, continuer</Button>
            {planes.length > 1 && (
              <Button
                type="button" variant="outline"
                onClick={() => {
                  const next = (choice + 1) % planes.length
                  setChoice(next)
                  use(planes[next])
                }}
              >
                Essayer un autre angle
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={onCancel}>Annuler</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-4 font-medium">2/2. Placez les deux repères aux extrémités d'un objet dont vous connaissez la taille</p>
          <p className="text-sm text-muted-foreground mt-1">
            L'objet doit être contre le mur. Plus il est grand, plus le résultat est juste.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <select
              aria-label="Objet de référence" value={reference} onChange={(event) => setReference(Number(event.target.value))}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {references.map(({ label, cm }, i) => (
                <option key={label} value={i}>{label}{cm ? ` (${cm.toLocaleString('fr-FR')} cm)` : ''}</option>
              ))}
            </select>
            {references[reference].cm === null && (
              <label className="flex items-center gap-2 text-sm">
                <Input inputMode="decimal" className="w-24" aria-label="Taille de l'objet en cm" value={custom} onChange={(event) => setCustom(event.target.value)} />
                cm
              </label>
            )}
            <Button type="button" disabled={!scale} onClick={() => scale && onDone(plane, scale)}>Voir sur mon mur</Button>
            <Button type="button" variant="ghost" onClick={() => setStep('angle')}>Retour</Button>
          </div>
        </>
      )}
    </div>
  )
}
