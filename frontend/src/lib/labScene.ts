/** Dessine un tirage encadré, vu de près ou accroché au mur à l'échelle réelle. */
import type { Crop, LabFrame, LabPaper, Point, Size } from './lab'
import { project, unproject, type Plane } from './wallPlane'

export type Picture = CanvasImageSource & Size
/** Le mur du client : sa photo, l'échelle, et où se trouve le centre du tirage (0 à 1). */
export type OwnWall = {
  picture: HTMLCanvasElement
  /** Orientation du mur dans la photo. */
  plane: Plane
  /** Unités du plan (pixels, vu de face) par millimètre réel. */
  scale: number
  position: Point
  /** Lumière de la pièce, appliquée au tirage pour l'accorder au mur. */
  light: string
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
export const ROOM = 2700
export const FLOOR = 330
export const EYE_LEVEL = 1550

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

export function drawWall(ctx: CanvasRenderingContext2D, W: number, H: number, spec: Pick<SceneSpec, 'wall' | 'view'>) {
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

/** Lumière de la pièce : assombrit et teinte le tirage si la photo est sombre ou colorée. */
export function roomLight(picture: HTMLCanvasElement): string {
  const sample = document.createElement('canvas')
  sample.width = sample.height = 16
  const ctx = sample.getContext('2d')
  if (!ctx) return '#ffffff'
  ctx.drawImage(picture, 0, 0, 16, 16)
  const { data } = ctx.getImageData(0, 0, 16, 16)
  const mean = [0, 0, 0]
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) mean[i % 4] += data[i] / 256
  const strongest = Math.max(1, ...mean)
  const brightness = Math.min(1, 0.62 + (0.6 * strongest) / 255)
  // Un quart de la teinte seulement : la couleur moyenne vient aussi de la peinture du mur.
  return `rgb(${mean.map((c) => Math.round(255 * brightness * (0.75 + (0.25 * c) / strongest))).join(',')})`
}

/** `spread` écarte les quatre baguettes, pour montrer l'assemblage. */
export function drawFrame(ctx: CanvasRenderingContext2D, outer: Rect, t: number, frame: LabFrame, spread = 0) {
  const { x, y, w, h } = outer
  // Quatre baguettes coupées en onglet, éclairées depuis le haut à gauche.
  const sides = [
    { light: 0.14, points: [[x, y], [x + w, y], [x + w - t, y + t], [x + t, y + t]], across: false, edge: [y, y + t] },
    { light: -0.06, points: [[x + w, y], [x + w, y + h], [x + w - t, y + h - t], [x + w - t, y + t]], across: true, edge: [x + w, x + w - t] },
    { light: -0.14, points: [[x + w, y + h], [x, y + h], [x + t, y + h - t], [x + w - t, y + h - t]], across: false, edge: [y + h, y + h - t] },
    { light: 0.06, points: [[x, y + h], [x, y], [x + t, y + t], [x + t, y + h - t]], across: true, edge: [x, x + t] },
  ]
  const next = random(7)
  const outward = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  for (const [i, side] of sides.entries()) {
    ctx.save()
    ctx.translate(outward[i][0] * spread, outward[i][1] * spread)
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
  if (spread) return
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

/** Taille hors tout du tirage encadré, en mm. */
export function outerSize({ print, frame, mat }: Pick<SceneSpec, 'print' | 'frame' | 'mat'>) {
  const margin = frame ? 2 * (mat + frame.width_mm) : 0
  return { w: print.width + margin, h: print.height + margin }
}

/** Dessine le tirage encadré et son ombre dans `outer`. Renvoie l'emplacement de la photo. */
export function drawPrint(ctx: CanvasRenderingContext2D, outer: Rect, scale: number, spec: SceneSpec): Rect {
  const { frame, crop, picture } = spec
  const border = frame ? frame.width_mm : 0
  const mat = frame ? spec.mat : 0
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
  return photo
}

type Flat = { key: string; picture: Picture | null; data: ImageData; margin: number; scale: number }
let lastFlat: Flat | null = null

/** Tirage vu de face sur fond transparent, gardé tant qu'il ne change pas (on le déplace souvent). */
function flatPrint(spec: SceneSpec, scale: number, light: string): Flat | null {
  const { picture, ...rest } = spec
  const key = JSON.stringify([rest.crop, rest.print, rest.frame, rest.mat, rest.finish, scale, light])
  if (lastFlat && lastFlat.key === key && lastFlat.picture === picture) return lastFlat
  const { w, h } = outerSize(spec)
  // De la place autour pour l'ombre, en mm.
  const margin = 110
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil((w + 2 * margin) * scale)
  canvas.height = Math.ceil((h + 2 * margin) * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const outer = { x: margin * scale, y: margin * scale, w: w * scale, h: h * scale }
  drawPrint(ctx, outer, scale, spec)
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = light
  ctx.fillRect(outer.x, outer.y, outer.w, outer.h)
  lastFlat = { key, picture, data: ctx.getImageData(0, 0, canvas.width, canvas.height), margin, scale }
  return lastFlat
}

/** Pose le tirage sur le mur du client, dans sa perspective. `rect` : la photo du mur à l'écran. */
function drawOnWall(ctx: CanvasRenderingContext2D, rect: Rect, own: OwnWall, spec: SceneSpec) {
  const { picture: wall, plane } = own
  const center = unproject(plane, wall, { x: own.position.x * wall.width, y: own.position.y * wall.height })
  if (!center) return
  const density = ctx.getTransform().a
  const fit = (rect.w / wall.width) * density
  const { w, h } = outerSize(spec)
  const around = (margin: number) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) =>
      project(plane, wall, {
        x: center.x + sx * (w / 2 + margin) * own.scale,
        y: center.y + sy * (h / 2 + margin) * own.scale,
      })
    )
  const corners = around(110)
  if (corners.some((c) => !c)) return
  const points = corners as Point[]

  // Définition du tirage à plat : celle de son côté le plus grand à l'écran.
  const side = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) * fit
  const wanted = Math.max(
    side(points[0], points[1]) / (w + 220), side(points[3], points[2]) / (w + 220),
    side(points[0], points[3]) / (h + 220), side(points[1], points[2]) / (h + 220)
  )
  // Arrondi par paliers, pour ne pas redessiner à chaque pas quand on le déplace.
  const stepped = 1.15 ** Math.ceil(Math.log(wanted) / Math.log(1.15))
  const flat = flatPrint(spec, Math.min(stepped, 2200 / Math.max(w + 220, h + 220)), own.light)
  if (!flat) return

  const left = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x)) * fit))
  const right = Math.min(Math.floor(rect.w * density), Math.ceil(Math.max(...points.map((p) => p.x)) * fit))
  const top = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y)) * fit))
  const bottom = Math.min(Math.floor(rect.h * density), Math.ceil(Math.max(...points.map((p) => p.y)) * fit))
  if (right <= left || bottom <= top) return

  // Chaque pixel de l'écran va chercher sa couleur sur le tirage à plat (interpolation bilinéaire).
  const layer = document.createElement('canvas')
  layer.width = right - left
  layer.height = bottom - top
  const layerCtx = layer.getContext('2d')!
  const out = layerCtx.createImageData(layer.width, layer.height)
  const { data: source, width: sw, height: sh } = flat.data
  const perUnit = flat.scale / own.scale
  const [originX, originY] = [(w / 2 + flat.margin) * flat.scale, (h / 2 + flat.margin) * flat.scale]
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const at = unproject(plane, wall, { x: (left + x + 0.5) / fit, y: (top + y + 0.5) / fit })
      if (!at) continue
      const fx = (at.x - center.x) * perUnit + originX - 0.5
      const fy = (at.y - center.y) * perUnit + originY - 0.5
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)]
      if (ix < 0 || iy < 0 || ix >= sw - 1 || iy >= sh - 1) continue
      const [tx, ty] = [fx - ix, fy - iy]
      const i = (iy * sw + ix) * 4
      const [a, b, c, d] = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]
      const [i2, i3, i4] = [i + 4, i + sw * 4, i + sw * 4 + 4]
      const [wa, wb, wc, wd] = [a * source[i + 3], b * source[i2 + 3], c * source[i3 + 3], d * source[i4 + 3]]
      const alpha = wa + wb + wc + wd
      if (alpha < 0.5) continue
      const o = (y * layer.width + x) * 4
      for (let k = 0; k < 3; k++) {
        out.data[o + k] = (wa * source[i + k] + wb * source[i2 + k] + wc * source[i3 + k] + wd * source[i4 + k]) / alpha
      }
      out.data[o + 3] = alpha
    }
  }
  layerCtx.putImageData(out, 0, 0)
  ctx.drawImage(layer, rect.x + left / density, rect.y + top / density, layer.width / density, layer.height / density)
}

/** Dessine la scène et renvoie la zone à l'échelle de laquelle on glisse : la photo, ou le mur du client. */
export function drawScene(ctx: CanvasRenderingContext2D, W: number, H: number, spec: SceneSpec): Rect {
  ctx.clearRect(0, 0, W, H)
  if (spec.view === 'own' && spec.own) {
    const { picture } = spec.own
    const fit = Math.min(W / picture.width, H / picture.height)
    const [w, h] = [picture.width * fit, picture.height * fit]
    const rect = { x: (W - w) / 2, y: (H - h) / 2, w, h }
    ctx.fillStyle = '#f5f5f5'
    ctx.fillRect(0, 0, W, H)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(picture, rect.x, rect.y, w, h)
    drawOnWall(ctx, rect, spec.own, spec)
    return rect
  }

  const { w, h } = outerSize(spec)
  const room = spec.view === 'room'
  const scale = room ? H / ROOM : Math.min((W * 0.8) / w, (H * 0.8) / h)
  const centerY = room ? H - (FLOOR + EYE_LEVEL) * scale : H * 0.49
  drawWall(ctx, W, H, spec)
  return drawPrint(ctx, { x: W / 2 - (w * scale) / 2, y: centerY - (h * scale) / 2, w: w * scale, h: h * scale }, scale, spec)
}

/** Photo d'exemple chargée depuis le site. */
export function loadPicture(url: string): Promise<Picture> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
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
