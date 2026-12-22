import { useSyncExternalStore } from 'react'
import { unitPrice, type Crop, type LabCatalog } from './lab'

export type CartItem = {
  id: string
  photoId: string
  filename: string
  thumb: string
  formatId: string
  landscape: boolean
  paperId: string
  frameId: string | null
  mat: boolean
  /** Degrés, sens horaire. Le cadrage porte sur la photo déjà tournée. */
  rotation: number
  crop: Crop
  quantity: number
}

const KEY = 'labomaton-panier'
const listeners = new Set<() => void>()

function read(): CartItem[] {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

let raw: string | null = null
let items: CartItem[] = []
function snapshot() {
  const current = localStorage.getItem(KEY)
  if (current !== raw) {
    raw = current
    items = read()
  }
  return items
}

function write(next: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(next))
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export const cart = {
  add: (item: Omit<CartItem, 'id'>) => write([...read(), { ...item, id: `${Date.now()}-${Math.random()}` }]),
  setQuantity: (id: string, quantity: number) =>
    write(read().map((item) => (item.id === id ? { ...item, quantity } : item))),
  remove: (id: string) => write(read().filter((item) => item.id !== id)),
  clear: () => write([]),
}

export const useCart = () => useSyncExternalStore(subscribe, snapshot)

/** Retrouve les produits d'un article. `null` si l'un d'eux n'est plus au catalogue. */
export function resolve(catalog: LabCatalog, item: CartItem) {
  const format = catalog.formats.find((f) => f.id === item.formatId)
  const paper = catalog.papers.find((p) => p.id === item.paperId)
  const frame = item.frameId ? catalog.frames.find((f) => f.id === item.frameId) : null
  if (!format || !paper || frame === undefined) return null
  return { format, paper, frame, unit: unitPrice(catalog.settings, format, paper, frame, item.mat) }
}
