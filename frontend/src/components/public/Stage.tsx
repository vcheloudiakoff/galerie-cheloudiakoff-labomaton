import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Slide = { key: string; url?: string; alt: string }

/**
 * Montre une image entière dans une zone de taille fixe, pour que les flèches ne bougent jamais.
 * On passe d'une image à l'autre avec les flèches ou en glissant (doigt ou souris).
 */
export function Stage({ slide, onStep, onOpen, className }: {
  slide: Slide
  /** Absent s'il n'y a qu'une image. */
  onStep?: (direction: 1 | -1) => void
  onOpen?: () => void
  className?: string
}) {
  const start = useRef<number | null>(null)
  const dragged = useRef(false)
  const [offset, setOffset] = useState(0)

  useEffect(() => setOffset(0), [slide.key])

  const end = (event: PointerEvent) => {
    if (start.current === null) return
    const distance = event.clientX - start.current
    start.current = null
    if (onStep && event.type === 'pointerup' && Math.abs(distance) > 50) onStep(distance < 0 ? 1 : -1)
    else setOffset(0)
  }

  const arrow = 'hidden sm:flex w-14 lg:w-20 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground transition-colors'
  const image = slide.url ? (
    <img
      key={slide.key}
      src={slide.url}
      alt={slide.alt}
      draggable={false}
      className={cn('h-full w-full object-contain animate-in fade-in duration-300', offset === 0 && 'transition-transform')}
      style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
    />
  ) : (
    <span className="text-muted-foreground">Pas d'image</span>
  )

  return (
    <div className={cn('flex select-none', className)}>
      {onStep && (
        <button type="button" aria-label="Œuvre précédente" className={arrow} onClick={() => onStep(-1)}>
          <ChevronLeft className="h-9 w-9" strokeWidth={1} />
        </button>
      )}
      <div
        className="flex-1 min-w-0 h-full overflow-hidden touch-pan-y"
        onPointerDown={(event) => {
          if (event.button) return
          start.current = event.clientX
          dragged.current = false
        }}
        onPointerMove={(event) => {
          if (start.current === null || !onStep) return
          const distance = event.clientX - start.current
          if (Math.abs(distance) < 8 && !dragged.current) return
          // Capturé seulement une fois le glissement commencé, pour laisser passer les simples clics.
          if (!dragged.current) event.currentTarget.setPointerCapture(event.pointerId)
          dragged.current = true
          setOffset(distance)
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
      >
        {onOpen && slide.url ? (
          <button
            type="button" aria-label="Voir en plein écran" className="block h-full w-full cursor-zoom-in"
            onClick={() => !dragged.current && onOpen()}
          >
            {image}
          </button>
        ) : (
          <div className="flex h-full w-full items-center justify-center">{image}</div>
        )}
      </div>
      {onStep && (
        <button type="button" aria-label="Œuvre suivante" className={arrow} onClick={() => onStep(1)}>
          <ChevronRight className="h-9 w-9" strokeWidth={1} />
        </button>
      )}
    </div>
  )
}

/** Sur mobile, sous l'image : on peut aussi glisser. */
export function StageCounter({ index, count, onStep }: {
  index: number
  count: number
  onStep: (direction: 1 | -1) => void
}) {
  const arrow = 'sm:hidden h-11 w-11 flex items-center justify-center'
  return (
    <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground tabular-nums">
      <button type="button" aria-label="Précédente" className={arrow} onClick={() => onStep(-1)}>
        <ChevronLeft className="h-6 w-6" strokeWidth={1.25} />
      </button>
      <span aria-live="polite">{index + 1} / {count}</span>
      <button type="button" aria-label="Suivante" className={arrow} onClick={() => onStep(1)}>
        <ChevronRight className="h-6 w-6" strokeWidth={1.25} />
      </button>
    </div>
  )
}
