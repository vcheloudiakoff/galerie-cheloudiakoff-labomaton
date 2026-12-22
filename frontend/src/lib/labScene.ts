/** Dessine un tirage encadré, vu de près ou accroché au mur à l'échelle réelle. */
import type { Crop, LabFrame, LabPaper, Point, Size } from './lab'

export type Picture = CanvasImageSource & Size
/** Le mur du client : sa photo, l'échelle, et où se trouve le centre du tirage (0 à 1). */
export type OwnWall = {
  picture: HTMLCanvasElement
  /** Pixels de la photo par millimètre réel. */
  scale: number
  position: Point
  /** Assombrissement appliqué au tirage pour l'accorder à la lumière de la pièce. */
  dim: number
}
export type SceneSpec = {
  picture: Picture | null
  crop: Crop
  print: Size
  frame: LabFrame | null
  /** Largeur du passe-partout en mm, 0 sans. */
  mat: number
  finish: LabPaper['finish']
  wall: string
  view: 'close' | 'room' | 'own'
  own?: OwnWall | null
}
export type Rect = { x: number; y: number; w: number; h: number }

export const walls = [
  { name: 'Blanc', color: '#edebe7' },
  { name: 'Gris', color: '#b9b8b4' },
  { name: 'Terre', color: '#b5806a' },
  { name: 'Nuit', color: '#2b3340' },
]

/** Hauteur de pièce visible, en mm. */
const ROOM = 2700
const FLOOR = 330
const EYE_LEVEL = 1550

function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const channels = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16)
    return Math.round(value + (target - value) * Math.abs(amount))
  })
  return `rgb(${channels.join(',')})`
}

/** Hasard reproductible : le veinage du bois ne bouge pas d'un rendu à l'autre. */
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function drawWall(ctx: CanvasRenderingContext2D, W: number, H: number, spec: SceneSpec) {
  ctx.fillStyle = spec.wall
  ctx.fillRect(0, 0, W, H)
  const light = ctx.createRadialGradient(W * 0.42, H * 0.2, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.8)
  light.addColorStop(0, 'rgba(255,255,255,0.28)')
  light.addColorStop(0.5, 'rgba(255,255,255,0)')
  light.addColorStop(1, 'rgba(0,0,0,0.16)')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, W, H)
  if (spec.view === 'close') return

  const mm = H / ROOM
  const floor = H - FLOOR * mm
  const ground = ctx.createLinearGradient(0, floor, 0, H)
  ground.addColorStop(0, '#8d857b')
  ground.addColorStop(1, '#aaa298')
  ctx.fillStyle = ground
  ctx.fillRect(0, floor, W, H - floor)
  ctx.fillStyle = shade(spec.wall, 0.35)
  ctx.fillRect(0, floor - 70 * mm, W, 70 * mm)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(0, floor - 1, W, 2)

  // Banc de galerie : 140 × 45 cm, pour donner l'échelle.
  const [bw, bh] = [1400 * mm, 450 * mm]
  const [bx, by] = [W / 2 - bw / 2, H - 130 * mm - bh]
  ctx.save()
  ctx.filter = 'blur(6px)'
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fillRect(bx - 10 * mm, by + bh - 20 * mm, bw + 20 * mm, 45 * mm)
  ctx.restore()
  ctx.fillStyle = '#3a332d'
  for (const x of [bx + 60 * mm, bx + bw - 110 * mm]) ctx.fillRect(x, by + 60 * mm, 50 * mm, bh - 60 * mm)
  const seat = ctx.createLinearGradient(0, by, 0, by + 80 * mm)
  seat.addColorStop(0, '#c9a57a')
  seat.addColorStop(1, '#94724c')
  ctx.fillStyle = seat
  ctx.fillRect(bx, by, bw, 80 * mm)
}

/** Luminosité moyenne de la pièce : plus elle est sombre, plus on assombrit le tirage. */
export function roomDim(picture: HTMLCanvasElement): number {
  const sample = document.createElement('canvas')
  sample.width = sample.height = 16
  const ctx = sample.getContext('2d')
  if (!ctx) return 0
  ctx.drawImage(picture, 0, 0, 16, 16)
  const { data } = ctx.getImageData(0, 0, 16, 16)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]
  return Math.min(0.35, Math.max(0, (0.6 - sum / (256 * 255)) * 0.7))
}

function drawFrame(ctx: CanvasRenderingContext2D, outer: Rect, t: number, frame: LabFrame) {
  const { x, y, w, h } = outer
  // Quatre baguettes coupées en onglet, éclairées depuis le haut à gauche.
  const sides = [
    { light: 0.14, points: [[x, y], [x + w, y], [x + w - t, y + t], [x + t, y + t]], across: false, edge: [y, y + t] },
    { light: -0.06, points: [[x + w, y], [x + w, y + h], [x + w - t, y + h - t], [x + w - t, y + t]], across: true, edge: [x + w, x + w - t] },
    { light: -0.14, points: [[x + w, y + h], [x, y + h], [x + t, y + h - t], [x + w - t, y + h - t]], across: false, edge: [y + h, y + h - t] },
    { light: 0.06, points: [[x, y + h], [x, y], [x + t, y + t], [x + t, y + h - t]], across: true, edge: [x, x + t] },
  ]
  const next = random(7)
  for (const side of sides) {
    ctx.save()
    ctx.beginPath()
    side.points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
    ctx.closePath()
    const [from, to] = side.edge
    const profile = side.across
      ? ctx.createLinearGradient(from, 0, to, 0)
      : ctx.createLinearGradient(0, from, 0, to)
    const metal = frame.material === 'metal'
    profile.addColorStop(0, shade(frame.color, side.light - 0.08))
    profile.addColorStop(metal ? 0.25 : 0.12, shade(frame.color, side.light + (metal ? 0.22 : 0.08)))
    profile.addColorStop(metal ? 0.5 : 0.85, shade(frame.color, side.light))
    profile.addColorStop(1, shade(frame.color, side.light - 0.16))
    ctx.fillStyle = profile
    ctx.fill()
    ctx.clip()
    if (!metal) {
      const count = Math.round(t * 1.2)
      for (let i = 0; i < count; i++) {
        const at = Math.min(from, to) + next() * t
        const wave = (next() - 0.5) * t * 0.25
        ctx.strokeStyle = `rgba(60,35,15,${0.05 + next() * 0.12})`
        ctx.lineWidth = 0.4 + next() * 0.8
        ctx.beginPath()
        if (side.across) {
          ctx.moveTo(at, y)
          ctx.bezierCurveTo(at + wave, y + h / 3, at - wave, y + (2 * h) / 3, at, y + h)
        } else {
          ctx.moveTo(x, at)
          ctx.bezierCurveTo(x + w / 3, at + wave, x + (2 * w) / 3, at - wave, x + w, at)
        }
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'
  ctx.lineWidth = 0.6
  for (const [ax, ay, bx, by] of [
    [x, y, x + t, y + t],
    [x + w, y, x + w - t, y + t],
    [x + w, y + h, x + w - t, y + h - t],
    [x, y + h, x + t, y + h - t],
  ]) {
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
}

/** Ombre portée par un bord en relief sur ce qu'il entoure. */
function innerShadow(ctx: CanvasRenderingContext2D, r: Rect, size: number, strength: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const top = ctx.createLinearGradient(0, r.y, 0, r.y + size)
  top.addColorStop(0, `rgba(0,0,0,${strength})`)
  top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top
  ctx.fillRect(r.x, r.y, r.w, size)
  const left = ctx.createLinearGradient(r.x, 0, r.x + size, 0)
  left.addColorStop(0, `rgba(0,0,0,${strength * 0.8})`)
  left.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = left
  ctx.fillRect(r.x, r.y, size, r.h)
  ctx.restore()
}

/** Dessine la scène et renvoie la zone à l'échelle de laquelle on glisse : la photo, ou le mur du client. */
export function drawScene(ctx: CanvasRenderingContext2D, W: number, H: number, spec: SceneSpec): Rect {
  const { print, frame, crop, picture } = spec
  const border = frame ? frame.width_mm : 0
  const mat = frame ? spec.mat : 0
  const outerMm = { w: print.width + 2 * (mat + border), h: print.height + 2 * (mat + border) }
  const own = spec.view === 'own' ? spec.own : null
  let scale = Math.min((W * 0.8) / outerMm.w, (H * 0.8) / outerMm.h)
  let center: Point = { x: W / 2, y: H * 0.49 }
  let ownRect: Rect | null = null

  ctx.clearRect(0, 0, W, H)
  if (own) {
    const fit = Math.min(W / own.picture.width, H / own.picture.height)
    const [w, h] = [own.picture.width * fit, own.picture.height * fit]
    ownRect = { x: (W - w) / 2, y: (H - h) / 2, w, h }
    scale = own.scale * fit
    center = { x: ownRect.x + own.position.x * w, y: ownRect.y + own.position.y * h }
    ctx.fillStyle = '#f5f5f5'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(own.picture, ownRect.x, ownRect.y, w, h)
  } else {
    if (spec.view === 'room') {
      scale = H / ROOM
      center = { x: W / 2, y: H - (FLOOR + EYE_LEVEL) * scale }
    }
    drawWall(ctx, W, H, spec)
  }

  ctx.save()
  if (ownRect) {
    ctx.beginPath()
    ctx.rect(ownRect.x, ownRect.y, ownRect.w, ownRect.h)
    ctx.clip()
  }

  const outer: Rect = {
    x: center.x - (outerMm.w * scale) / 2,
    y: center.y - (outerMm.h * scale) / 2,
    w: outerMm.w * scale,
    h: outerMm.h * scale,
  }
  const depth = Math.max(1.5, (frame ? 26 : 5) * scale)
  for (const [blur, offset, alpha] of [[depth * 2.4, depth * 1.2, 0.3], [depth * 0.7, depth * 0.35, 0.28]]) {
    ctx.save()
    ctx.shadowColor = `rgba(0,0,0,${alpha})`
    // Les ombres ignorent l'échelle du contexte (écrans haute densité).
    const density = ctx.getTransform().a
    ctx.shadowBlur = blur * density
    ctx.shadowOffsetX = offset * 0.5 * density
    ctx.shadowOffsetY = offset * density
    ctx.fillStyle = '#fff'
    ctx.fillRect(outer.x, outer.y, outer.w, outer.h)
    ctx.restore()
  }

  const inset = (r: Rect, by: number): Rect => ({ x: r.x + by, y: r.y + by, w: r.w - 2 * by, h: r.h - 2 * by })
  const inside = inset(outer, border * scale)
  const photo = inset(inside, mat * scale)

  if (mat) {
    ctx.fillStyle = '#f8f6f1'
    ctx.fillRect(inside.x, inside.y, inside.w, inside.h)
    const bevel = Math.max(1, 2.5 * scale)
    const edge = inset(photo, -bevel)
    ctx.fillStyle = '#d9d5cc'
    ctx.fillRect(edge.x, edge.y, edge.w, edge.h)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(edge.x + bevel, edge.y + bevel, edge.w - bevel, edge.h - bevel)
  }

  if (picture) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      picture,
      crop.x * picture.width, crop.y * picture.height, crop.w * picture.width, crop.h * picture.height,
      photo.x, photo.y, photo.w, photo.h
    )
  } else {
    ctx.fillStyle = '#e4e1db'
    ctx.fillRect(photo.x, photo.y, photo.w, photo.h)
  }

  // Rendu du papier : le mat adoucit les noirs, le brillant accroche la lumière.
  if (spec.finish === 'mat') {
    ctx.fillStyle = 'rgba(255,252,245,0.05)'
    ctx.fillRect(photo.x, photo.y, photo.w, photo.h)
  } else {
    const strength = spec.finish === 'brillant' ? 0.16 : 0.06
    const sheen = ctx.createLinearGradient(photo.x, photo.y, photo.x + photo.w, photo.y + photo.h)
    sheen.addColorStop(0.1, 'rgba(255,255,255,0)')
    sheen.addColorStop(0.28, `rgba(255,255,255,${strength})`)
    sheen.addColorStop(0.42, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.fillRect(photo.x, photo.y, photo.w, photo.h)
  }

  if (frame) {
    innerShadow(ctx, inside, Math.max(2, 14 * scale), 0.28)
    drawFrame(ctx, outer, border * scale, frame)
  }
  if (own?.dim) {
    ctx.fillStyle = `rgba(0,0,0,${own.dim})`
    ctx.fillRect(outer.x, outer.y, outer.w, outer.h)
  }
  ctx.restore()
  return ownRect ?? photo
}

/** Vignette JPEG pour le panier. */
export function sceneThumbnail(spec: SceneSpec): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 360
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  drawScene(ctx, 360, 360, { ...spec, view: 'close' })
  return canvas.toDataURL('image/jpeg', 0.8)
}

/**
 * Découpe `crop` dans la photo tournée de `rotation` degrés, à la taille `scale` (1 = pleine définition).
 */
export function cutPicture(source: Picture, rotation: number, crop: Crop, scale = 1): HTMLCanvasElement {
  const sideways = rotation % 180 !== 0
  const width = sideways ? source.height : source.width
  const height = sideways ? source.width : source.height
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(crop.w * width * scale))
  canvas.height = Math.max(1, Math.round(crop.h * height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.scale(scale, scale)
  ctx.translate(width / 2 - Math.round(crop.x * width), height / 2 - Math.round(crop.y * height))
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  return canvas
}

export const whole: Crop = { x: 0, y: 0, w: 1, h: 1 }

/** Ouvre une photo à l'endroit, réduite pour l'écran, avec sa taille d'origine. */
export async function openPicture(file: Blob): Promise<{ picture: HTMLCanvasElement; size: Size }> {
  const bitmap = await createImageBitmap(file)
  const size = { width: bitmap.width, height: bitmap.height }
  const ratio = Math.min(1, 2400 / Math.max(size.width, size.height))
  const picture = document.createElement('canvas')
  picture.width = Math.max(1, Math.round(size.width * ratio))
  picture.height = Math.max(1, Math.round(size.height * ratio))
  const ctx = picture.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, picture.width, picture.height)
  bitmap.close()
  return { picture, size }
}
