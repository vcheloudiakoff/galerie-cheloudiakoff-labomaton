import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { pixelsPerMm, type Point } from '@/lib/lab'

const references = [
  { label: 'Feuille A4, grand côté', cm: 29.7 },
  { label: 'Porte intérieure, hauteur', cm: 204 },
  { label: 'Autre objet mesuré', cm: null },
]

/** Donne l'échelle d'une photo de mur : deux repères posés sur un objet de taille connue. */
export function WallScale({ picture, onDone, onCancel }: {
  picture: HTMLCanvasElement
  onDone: (scale: number) => void
  onCancel: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [points, setPoints] = useState<[Point, Point]>([{ x: 0.5, y: 0.35 }, { x: 0.5, y: 0.65 }])
  const [reference, setReference] = useState(0)
  const [custom, setCustom] = useState('')

  useEffect(() => {
    canvas.current?.getContext('2d')?.drawImage(picture, 0, 0)
  }, [picture])

  const length = references[reference].cm ?? Number(custom.replace(',', '.'))
  const scale = pixelsPerMm(points, picture, length * 10)

  const place = (index: number, point: Point) => {
    const inside = { x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) }
    setPoints(([a, b]) => (index ? [a, inside] : [inside, b]))
  }
  const drag = (index: number, event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = canvas.current!.getBoundingClientRect()
    place(index, { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height })
  }

  return (
    <div>
      <div className="bg-muted flex justify-center">
        <div className="relative">
          <canvas
            ref={canvas} width={picture.width} height={picture.height}
            className="block w-auto max-w-full max-h-[50vh] lg:max-h-[calc(100vh-20rem)]"
          />
          <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
            {[['#000', 5], ['#fff', 2]].map(([stroke, width]) => (
              <line
                key={stroke} x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y}
                stroke={String(stroke)} strokeWidth={width} strokeOpacity={stroke === '#000' ? 0.5 : 1} vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {points.map((point, i) => (
            <button
              key={i} type="button" aria-label={`Repère ${i + 1}`}
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.6)] touch-none cursor-grab active:cursor-grabbing"
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={(event) => drag(i, event)}
              onKeyDown={(event) => {
                const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
                if (!step) return
                event.preventDefault()
                place(i, { x: point.x + step[0] * 0.005, y: point.y + step[1] * 0.005 })
              }}
            >
              <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.7)]" />
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 font-medium">Placez les deux repères aux extrémités d'un objet dont vous connaissez la taille</p>
      <p className="text-sm text-muted-foreground mt-1">
        L'objet doit être contre le mur, et la photo prise bien de face. Plus il est grand, plus le résultat est juste.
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
        <Button type="button" disabled={!scale} onClick={() => scale && onDone(scale)}>Voir sur mon mur</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Annuler</Button>
      </div>
    </div>
  )
}
