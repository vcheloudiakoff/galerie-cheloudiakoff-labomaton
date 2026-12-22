import { useEffect, useRef, type PointerEvent } from 'react'
import { drawScene, type Rect, type SceneSpec } from '@/lib/labScene'
import { cn } from '@/lib/utils'

/**
 * Aperçu du tirage. Avec `onMove`, on déplace la photo (ou le tirage, sur le mur du client) au doigt,
 * à la souris ou aux flèches ; `onZoom` reçoit la molette et le pincement. Les déplacements sont en
 * fraction de la photo (ou du mur).
 */
export function Scene({
  spec,
  label,
  className,
  ratio,
  onMove,
  onZoom,
}: {
  spec: SceneSpec
  label: string
  className?: string
  /** Proportions imposées, quand la hauteur n'est pas fixée par `className`. */
  ratio?: number
  onMove?: (dx: number, dy: number) => void
  onZoom?: (factor: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const photo = useRef<Rect>()
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const latest = useRef({ spec, onZoom })
  latest.current = { spec, onZoom }

  const paint = useRef(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { clientWidth: W, clientHeight: H } = canvas
    if (!W || !H) return
    const density = Math.min(2, window.devicePixelRatio || 1)
    const [width, height] = [Math.round(W * density), Math.round(H * density)]
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    ctx.setTransform(density, 0, 0, density, 0, 0)
    photo.current = drawScene(ctx, W, H, latest.current.spec)
  })

  useEffect(() => {
    const frame = requestAnimationFrame(paint.current)
    return () => cancelAnimationFrame(frame)
  }, [spec])

  useEffect(() => {
    const canvas = ref.current!
    const observer = new ResizeObserver(() => paint.current())
    observer.observe(canvas)
    // React pose la molette en écouteur passif : preventDefault y serait ignoré.
    const wheel = (event: WheelEvent) => {
      if (!latest.current.onZoom) return
      event.preventDefault()
      latest.current.onZoom(Math.exp(-event.deltaY / 600))
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      canvas.removeEventListener('wheel', wheel)
    }
  }, [])

  const spread = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const move = (event: PointerEvent) => {
    const before = pointers.current.get(event.pointerId)
    if (!before || !photo.current || !onMove) return
    const point = { x: event.clientX, y: event.clientY }
    if (pointers.current.size === 2) {
      const distance = spread()
      pointers.current.set(event.pointerId, point)
      if (distance > 0) onZoom?.(spread() / distance)
      return
    }
    pointers.current.set(event.pointerId, point)
    onMove((point.x - before.x) / photo.current.w, (point.y - before.y) / photo.current.h)
  }
  const release = (event: PointerEvent) => pointers.current.delete(event.pointerId)

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      tabIndex={onMove ? 0 : undefined}
      style={{ aspectRatio: ratio }}
      className={cn('block w-full', onMove && 'cursor-grab active:cursor-grabbing touch-none', className)}
      onPointerDown={(event) => {
        if (!onMove) return
        event.currentTarget.setPointerCapture(event.pointerId)
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(event) => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
        if (!step || !onMove) return
        event.preventDefault()
        onMove(step[0] * 0.02, step[1] * 0.02)
      }}
    />
  )
}
