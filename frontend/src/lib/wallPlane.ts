/**
 * Orientation d'un mur photographié de travers.
 *
 * Le mur est un plan face à un appareil de focale `f` (en pixels). `right` et `down` sont ses axes
 * horizontal et vertical dans le repère de l'appareil. Les coordonnées (u, v) sur le mur partent du
 * centre de la photo ; de face, une unité vaut un pixel.
 */
import type { Point, Size } from './lab'

type Vec = [number, number, number]
export type Plane = { right: Vec; down: Vec; f: number }
export type Segment = { x1: number; y1: number; x2: number; y2: number; length: number }

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
const mix = (a: Vec, s: number, b: Vec, t: number): Vec => [
  a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t,
]
const unit = (a: Vec): Vec => {
  const length = Math.hypot(...a)
  return [a[0] / length, a[1] / length, a[2] / length]
}
const rad = (degrees: number) => (degrees * Math.PI) / 180

/** Focale en pixels depuis l'équivalent 24×36. 26 mm : un téléphone courant. */
export const focalPixels = (photo: Size, mm35 = 26) => (mm35 / 43.27) * Math.hypot(photo.width, photo.height)

export const facing = (f: number): Plane => ({ right: [1, 0, 0], down: [0, 1, 0], f })

/** Du mur vers la photo (pixels). `null` si le point passe derrière l'appareil. */
export function project({ right, down, f }: Plane, photo: Size, { x: u, y: v }: Point): Point | null {
  const z = f + u * right[2] + v * down[2]
  if (z < f * 0.05) return null
  return {
    x: photo.width / 2 + (f * (u * right[0] + v * down[0])) / z,
    y: photo.height / 2 + (f * (u * right[1] + v * down[1])) / z,
  }
}

/** De la photo (pixels) vers le mur. `null` au-delà de l'horizon du mur. */
export function unproject({ right, down, f }: Plane, photo: Size, { x, y }: Point): Point | null {
  const normal = cross(right, down)
  const ray: Vec = [x - photo.width / 2, y - photo.height / 2, f]
  const s = (f * normal[2]) / dot(normal, ray)
  if (!(s > 0) || s > 20) return null
  const onWall: Vec = [ray[0] * s, ray[1] * s, ray[2] * s - f]
  return { x: dot(onWall, right), y: dot(onWall, down) }
}

/** Échelle du mur (unités du plan par mm) d'après deux points de la photo distants de `mm` en vrai. */
export function wallScale(plane: Plane, photo: Size, [from, to]: Point[], mm: number): number | null {
  const [a, b] = [unproject(plane, photo, from), unproject(plane, photo, to)]
  if (!a || !b || !(mm > 0) || !Number.isFinite(mm)) return null
  const distance = Math.hypot(a.x - b.x, a.y - b.y)
  return distance >= 10 ? distance / mm : null
}

/** Angle entre le mur et la photo, en degrés : 0 de face. */
export const tilt = ({ right, down }: Plane) =>
  (Math.acos(Math.min(1, Math.abs(cross(right, down)[2]))) * 180) / Math.PI

/** Orientation d'après quatre points (hg, hd, bd, bg) qui forment un rectangle dans la réalité. */
export function planeFromQuad(quad: Point[], photo: Size, f: number): Plane | null {
  const [a, b, c, d] = quad.map(({ x, y }): Vec => [(x - photo.width / 2) / f, (y - photo.height / 2) / f, 1])
  let right = cross(cross(a, b), cross(d, c))
  let down = cross(cross(a, d), cross(b, c))
  if (Math.hypot(...right) < 1e-12 || Math.hypot(...down) < 1e-12) return null
  right = unit(right)
  down = unit(down)
  if (right[0] < 0) right = mix(right, -1, right, 0)
  if (down[1] < 0) down = mix(down, -1, down, 0)
  right = unit(mix(right, 1, down, -dot(right, down)))
  const plane = { right, down, f }
  return Number.isFinite(right[0]) && tilt(plane) < 75 ? plane : null
}

/** Un rectangle du mur bien visible dans la photo, pour les poignées de réglage. */
export function quadFor(plane: Plane, photo: Size): Point[] {
  for (let k = 0.28; k > 0.02; k *= 0.9) {
    const [u, v] = [photo.width * k, photo.height * k]
    const quad = [[-u, -v], [u, -v], [u, v], [-u, v]].map(([x, y]) => project(plane, photo, { x, y }))
    const visible = quad.every(
      (p) => p && p.x > photo.width * 0.08 && p.x < photo.width * 0.92 && p.y > photo.height * 0.08 && p.y < photo.height * 0.92
    )
    if (visible) return quad as Point[]
  }
  const [w, h] = [photo.width, photo.height]
  return [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]].map(([x, y]) => ({ x: x * w, y: y * h }))
}

/** Segments droits d'une image en niveaux de gris : on regroupe les pixels voisins de même direction. */
export function findSegments(gray: Float32Array, width: number, height: number): Segment[] {
  const size = width * height
  const strength = new Float32Array(size)
  const angle = new Float32Array(size)
  const order: number[] = []
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const i = y * width + x
      const a = gray[i + width + 1] - gray[i]
      const b = gray[i + 1] - gray[i + width]
      const [gx, gy] = [(a + b) / 2, (a - b) / 2]
      strength[i] = Math.hypot(gx, gy)
      angle[i] = Math.atan2(gx, -gy)
      if (strength[i] > 3) order.push(i)
    }
  }
  order.sort((i, j) => strength[j] - strength[i])

  const used = new Uint8Array(size)
  const shortest = 0.05 * Math.min(width, height)
  const segments: Segment[] = []
  const tolerance = rad(22.5)
  for (const seed of order) {
    if (used[seed]) continue
    const region = [seed]
    used[seed] = 1
    let [dx, dy] = [Math.cos(angle[seed]), Math.sin(angle[seed])]
    let direction = angle[seed]
    for (let n = 0; n < region.length; n++) {
      const x = region[n] % width
      const y = (region[n] - x) / width
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const j = ny * width + nx
          if (used[j] || strength[j] <= 3) continue
          const gap = Math.abs(angle[j] - direction) % (2 * Math.PI)
          if (Math.min(gap, 2 * Math.PI - gap) > tolerance) continue
          used[j] = 1
          region.push(j)
          dx += Math.cos(angle[j])
          dy += Math.sin(angle[j])
          direction = Math.atan2(dy, dx)
        }
      }
    }
    if (region.length < shortest) continue

    // Droite ajustée sur la région (axe principal, pondéré par le contraste).
    let [sum, cx, cy] = [0, 0, 0]
    for (const i of region) {
      const s = strength[i]
      sum += s
      cx += s * (i % width)
      cy += s * Math.floor(i / width)
    }
    cx /= sum
    cy /= sum
    let [xx, yy, xy] = [0, 0, 0]
    for (const i of region) {
      const s = strength[i]
      const [px, py] = [(i % width) - cx, Math.floor(i / width) - cy]
      xx += s * px * px
      yy += s * py * py
      xy += s * px * py
    }
    const theta = 0.5 * Math.atan2(2 * xy, xx - yy)
    const [ux, uy] = [Math.cos(theta), Math.sin(theta)]
    let [from, to, side1, side2] = [0, 0, 0, 0]
    for (const i of region) {
      const [px, py] = [(i % width) - cx, Math.floor(i / width) - cy]
      const along = px * ux + py * uy
      const across = py * ux - px * uy
      from = Math.min(from, along)
      to = Math.max(to, along)
      side1 = Math.min(side1, across)
      side2 = Math.max(side2, across)
    }
    const length = to - from
    const thickness = side2 - side1 + 1
    if (length < shortest || thickness > Math.max(5, length / 12) || region.length < 0.5 * length) continue
    segments.push({ x1: cx + from * ux, y1: cy + from * uy, x2: cx + to * ux, y2: cy + to * uy, length })
  }
  return segments.sort((a, b) => b.length - a.length).slice(0, 250)
}

/**
 * Orientations possibles, la plus probable d'abord. On cherche la verticale sur laquelle s'alignent
 * le plus de segments, puis l'angle du mur autour d'elle. Liste vide si rien n'est assez net.
 */
export function planesFromSegments(segments: Segment[], photo: Size, f: number): Plane[] {
  const lines = segments.map((s) => {
    const x = (s.x1 + s.x2) / 2 - photo.width / 2
    const y = (s.y1 + s.y2) / 2 - photo.height / 2
    return { x, y, dx: (s.x2 - s.x1) / s.length, dy: (s.y2 - s.y1) / s.length, weight: s.length }
  })
  type Line = (typeof lines)[number]
  /** Longueur de segments compatibles avec la direction `d`, à environ `sigma` degrés près. */
  const support = (list: Line[], d: Vec, sigma: number) => {
    let score = 0
    for (const { x, y, dx, dy, weight } of list) {
      // Dans la photo, une direction de l'espace pointe vers son point de fuite.
      const [vx, vy] = [f * d[0] - x * d[2], f * d[1] - y * d[2]]
      const sine = (dx * vy - dy * vx) / (Math.hypot(vx, vy) || 1)
      const error = sine / Math.sin(rad(sigma))
      if (error * error < 9) score += weight * Math.exp(-error * error)
    }
    return score
  }
  const reach = Math.min(photo.width, photo.height)

  const upright = lines.filter((l) => Math.abs(l.dx) < Math.sin(rad(30)))
  const vertical = (pitch: number, roll: number): Vec => [
    Math.sin(rad(roll)) * Math.cos(rad(pitch)), Math.cos(rad(roll)) * Math.cos(rad(pitch)), Math.sin(rad(pitch)),
  ]
  let best = { pitch: 0, roll: 0, score: 0 }
  const search = (pitch: number, roll: number, span: [number, number], step: number, sigma: number) => {
    best = { pitch, roll, score: -1 }
    for (let p = pitch - span[0]; p <= pitch + span[0] + 1e-9; p += step) {
      for (let r = roll - span[1]; r <= roll + span[1] + 1e-9; r += step) {
        // Léger avantage à l'appareil tenu droit, pour départager les cas pauvres en lignes.
        const score = support(upright, vertical(p, r), sigma) * (1 - 0.002 * (Math.abs(p) + 2 * Math.abs(r)))
        if (score > best.score) best = { pitch: p, roll: r, score }
      }
    }
  }
  search(0, 0, [45, 14], 1, 1.5)
  search(best.pitch, best.roll, [1.5, 1.5], 0.125, 0.8)
  const hasVertical = best.score > 0.25 * reach
  const down = hasVertical ? vertical(best.pitch, best.roll) : ([0, 1, 0] as Vec)

  const level = lines.filter((l) => {
    const [vx, vy] = [f * down[0] - l.x * down[2], f * down[1] - l.y * down[2]]
    return Math.abs(l.dx * vy - l.dy * vx) / Math.hypot(vx, vy) > Math.sin(rad(12))
  })
  const across = unit(cross(down, [0, 0, 1]))
  const depth = cross(across, down)
  const angles: { yaw: number; score: number }[] = []
  for (let yaw = -68; yaw <= 68; yaw += 0.25) {
    angles.push({ yaw, score: support(level, mix(across, Math.cos(rad(yaw)), depth, Math.sin(rad(yaw))), 1) })
  }
  angles.sort((a, b) => b.score - a.score)
  const kept: typeof angles = []
  for (const candidate of angles) {
    if (candidate.score < Math.max(0.25 * reach, 0.35 * angles[0].score) || kept.length === 3) break
    if (kept.every((k) => Math.abs(k.yaw - candidate.yaw) > 12)) kept.push(candidate)
  }
  if (!kept.length) return hasVertical ? [{ right: across, down, f }] : []
  return kept.map(({ yaw }) => ({ right: unit(mix(across, Math.cos(rad(yaw)), depth, Math.sin(rad(yaw)))), down, f }))
}

/** Cherche l'orientation du mur dans une photo. */
export function detectPlanes(picture: HTMLCanvasElement, f: number): Plane[] {
  const ratio = Math.min(1, 900 / Math.max(picture.width, picture.height))
  const small = document.createElement('canvas')
  small.width = Math.round(picture.width * ratio)
  small.height = Math.round(picture.height * ratio)
  const ctx = small.getContext('2d')
  if (!ctx) return []
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture, 0, 0, small.width, small.height)
  const { data } = ctx.getImageData(0, 0, small.width, small.height)
  const gray = new Float32Array(small.width * small.height)
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.3 * data[4 * i] + 0.59 * data[4 * i + 1] + 0.11 * data[4 * i + 2]
  }
  const planes = planesFromSegments(findSegments(gray, small.width, small.height), small, f * ratio)
  return planes.map((plane) => ({ ...plane, f }))
}

/** Focale équivalente 24×36 inscrite par l'appareil dans un JPEG. */
export async function focalFromExif(file: Blob): Promise<number | undefined> {
  try {
    const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer())
    if (view.getUint16(0) !== 0xffd8) return undefined
    let at = 2
    while (view.getUint16(at) !== 0xffe1 || view.getUint32(at + 4) !== 0x45786966) at += 2 + view.getUint16(at + 2)
    const tiff = at + 10
    const little = view.getUint16(tiff) === 0x4949
    const find = (directory: number, tag: number) => {
      const count = view.getUint16(directory, little)
      for (let i = 0; i < count; i++) {
        const entry = directory + 2 + 12 * i
        if (view.getUint16(entry, little) === tag) return entry + 8
      }
    }
    const pointer = find(tiff + view.getUint32(tiff + 4, little), 0x8769)
    const value = pointer && find(tiff + view.getUint32(pointer, little), 0xa405)
    const mm = value ? view.getUint16(value, little) : 0
    return mm >= 10 && mm <= 300 ? mm : undefined
  } catch {
    // Données absentes ou illisibles : on garde la focale par défaut.
    return undefined
  }
}
