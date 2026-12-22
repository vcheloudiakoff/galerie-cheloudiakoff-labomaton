/** Labomaton : types du catalogue et calculs (prix, cadrage, résolution). */

export type LabFormat = { id: string; width_mm: number; height_mm: number }
export type LabPaper = {
  id: string
  name: string
  description: string
  finish: 'mat' | 'satin' | 'brillant'
  price_m2_cents: number
}
export type LabFrame = {
  id: string
  name: string
  material: 'metal' | 'wood'
  color: string
  width_mm: number
  price_m_cents: number
}
export type LabSettings = {
  print_fee_cents: number
  frame_fee_cents: number
  mat_mm: number
  mat_m2_cents: number
  shipping_print_cents: number
  shipping_framed_cents: number
  min_dpi: number
}
export type LabCatalog = {
  open: boolean
  settings: LabSettings
  formats: LabFormat[]
  papers: LabPaper[]
  frames: LabFrame[]
}

export type LabPhoto = { id: string; filename: string; width: number; height: number }
export type Crop = { x: number; y: number; w: number; h: number }
export type Size = { width: number; height: number }
export type Point = { x: number; y: number }

export type LabOrderItem = {
  photo_id: string
  filename: string
  width_mm: number
  height_mm: number
  paper: string
  frame: string | null
  mat_mm: number
  rotation: number
  crop: Crop
  dpi: number
  quantity: number
  unit_cents: number
}
export type LabStatus = 'new' | 'confirmed' | 'production' | 'ready' | 'done' | 'cancelled'
export type PublicLabOrder = {
  number: number
  token: string
  delivery: 'pickup' | 'shipping'
  status: LabStatus
  items: LabOrderItem[]
  items_cents: number
  shipping_cents: number
  total_cents: number
  created_at: string
}
export type LabOrder = PublicLabOrder & {
  id: string
  name: string
  email: string
  phone: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  note: string | null
}

export const statusLabels: Record<LabStatus, string> = {
  new: 'À confirmer',
  confirmed: 'Confirmée',
  production: 'En fabrication',
  ready: 'Prête ou expédiée',
  done: 'Terminée',
  cancelled: 'Annulée',
}

export const finishLabels = { mat: 'Mat', satin: 'Satiné', brillant: 'Brillant' }

export const orderNumber = (n: number) => `LAB-${String(n).padStart(4, '0')}`

export const euros = (cents: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100)

export const cm = (mm: number) => (mm / 10).toLocaleString('fr-FR')

/** Prix d'un tirage, arrondi à l'euro. Même calcul que `unit_price` dans backend/src/models/lab.rs. */
export function unitPrice(
  s: LabSettings,
  format: LabFormat,
  paper: LabPaper,
  frame: LabFrame | null,
  mat: boolean
): number {
  const { width_mm: w, height_mm: h } = format
  let cents = s.print_fee_cents + (paper.price_m2_cents * w * h) / 1e6
  if (frame) {
    const margin = mat ? 2 * s.mat_mm : 0
    if (mat) cents += (s.mat_m2_cents * (w + margin) * (h + margin)) / 1e6
    cents += s.frame_fee_cents + (frame.price_m_cents * 2 * (w + margin + h + margin)) / 1e3
  }
  return Math.round(cents / 100) * 100
}

export function printSize(format: LabFormat, landscape: boolean): Size {
  return landscape
    ? { width: format.height_mm, height: format.width_mm }
    : { width: format.width_mm, height: format.height_mm }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Cadrage : `cx`, `cy` centre visé (0 à 1), `zoom` ≥ 1. Reste toujours dans la photo. */
export type Framing = { cx: number; cy: number; zoom: number }
export const centered: Framing = { cx: 0.5, cy: 0.5, zoom: 1 }

export function cropFor(photo: Size, print: Size, { cx, cy, zoom }: Framing): Crop {
  const ratio = photo.width / photo.height / (print.width / print.height)
  const w = Math.min(1, 1 / ratio) / zoom
  const h = Math.min(1, ratio) / zoom
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h }
}

export const dpiFor = (photo: Size, print: Size, crop: Crop) =>
  (crop.w * photo.width) / (print.width / 25.4)

/** Échelle d'une photo de mur, d'après deux repères (0 à 1) distants de `mm`. `null` si inutilisable. */
export function pixelsPerMm([a, b]: [Point, Point], photo: Size, mm: number): number | null {
  const pixels = Math.hypot((a.x - b.x) * photo.width, (a.y - b.y) * photo.height)
  return pixels >= 10 && mm > 0 && Number.isFinite(mm) ? pixels / mm : null
}

export function quality(dpi: number): { label: string; level: 3 | 2 | 1 } {
  if (dpi >= 200) return { label: 'Netteté excellente', level: 3 }
  if (dpi >= 140) return { label: 'Très bonne netteté', level: 2 }
  return { label: "Netteté correcte, à regarder d'un peu loin", level: 1 }
}

export type FormatFit = {
  format: LabFormat
  dpi: number
  /** Part de la photo conservée (1 = aucun recadrage). */
  kept: number
  available: boolean
}

/** Ce que donne la photo dans chaque format proposé. */
export function fitFormats(catalog: LabCatalog, photo: Size, landscape: boolean): FormatFit[] {
  return catalog.formats.map((format) => {
    const print = printSize(format, landscape)
    const crop = cropFor(photo, print, centered)
    const dpi = dpiFor(photo, print, crop)
    return { format, dpi, kept: crop.w * crop.h, available: dpi >= catalog.settings.min_dpi }
  })
}

/** Format proposé d'office : celui qui recadre le moins, puis le plus proche de 40 cm de large. */
export function bestFit(fits: FormatFit[]): FormatFit | undefined {
  const distance = (fit: FormatFit) => Math.abs(fit.format.width_mm - 400)
  return fits
    .filter((fit) => fit.available)
    .sort((a, b) => Math.round(b.kept * 50) - Math.round(a.kept * 50) || distance(a) - distance(b))[0]
}

export function shippingFor(s: LabSettings, delivery: 'pickup' | 'shipping', framed: boolean): number {
  if (delivery === 'pickup') return 0
  return framed ? s.shipping_framed_cents : s.shipping_print_cents
}
