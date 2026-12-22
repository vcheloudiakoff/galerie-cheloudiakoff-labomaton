import { describe, expect, it } from 'vitest'
import { bestFit, centered, cropFor, dpiFor, fitFormats, pixelsPerMm, printSize, shippingFor, unitPrice } from '@/lib/lab'
import { catalog } from './labCatalog'

const { settings, formats, papers, frames } = catalog
const find = (id: string) => formats.find((f) => f.id === id)!

describe('labomaton', () => {
  it('calcule les mêmes prix que le serveur (voir lab_order_from_photo_to_admin)', () => {
    expect(unitPrice(settings, find('30x40'), papers[0], null, false)).toBe(1500)
    expect(unitPrice(settings, find('50x70'), papers[1], frames[0], true)).toBe(13500)
  })

  it('ne compte pas de passe-partout sans cadre', () => {
    expect(unitPrice(settings, find('30x40'), papers[0], null, true)).toBe(1500)
  })

  it('garde le cadrage dans la photo et au bon rapport', () => {
    const photo = { width: 6000, height: 4000 }
    const print = printSize(find('30x40'), true)
    for (const framing of [centered, { cx: -3, cy: 9, zoom: 2.5 }, { cx: 0.9, cy: 0.1, zoom: 1 }]) {
      const crop = cropFor(photo, print, framing)
      expect(crop.x).toBeGreaterThanOrEqual(0)
      expect(crop.y).toBeGreaterThanOrEqual(0)
      expect(crop.x + crop.w).toBeLessThanOrEqual(1 + 1e-9)
      expect(crop.y + crop.h).toBeLessThanOrEqual(1 + 1e-9)
      expect((crop.w * photo.width) / (crop.h * photo.height)).toBeCloseTo(4 / 3)
    }
    // 40 cm = 15,75 pouces pour 5333 pixels.
    expect(dpiFor(photo, print, cropFor(photo, print, centered))).toBeCloseTo(338.7, 1)
  })

  it('propose un format sans recadrage et bloque les formats trop grands', () => {
    const fits = fitFormats(catalog, { width: 3000, height: 2000 }, true)
    expect(bestFit(fits)?.format.id).toBe('40x60')
    expect(fits.find((f) => f.format.id === '100x150')?.available).toBe(false)
    expect(bestFit(fitFormats(catalog, { width: 500, height: 300 }, true))).toBeUndefined()
  })

  it("déduit l'échelle d'un mur de deux repères", () => {
    const wall = { width: 2000, height: 1000 }
    // 600 px de large et 800 px de haut : 1000 px pour 2 m.
    expect(pixelsPerMm([{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.9 }], wall, 2000)).toBeCloseTo(0.5)
    expect(pixelsPerMm([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }], wall, 297)).toBeNull()
    expect(pixelsPerMm([{ x: 0, y: 0 }, { x: 1, y: 1 }], wall, NaN)).toBeNull()
    expect(pixelsPerMm([{ x: 0, y: 0 }, { x: 1, y: 1 }], wall, 0)).toBeNull()
  })

  it('calcule la livraison', () => {
    expect(shippingFor(settings, 'pickup', true)).toBe(0)
    expect(shippingFor(settings, 'shipping', false)).toBe(1200)
    expect(shippingFor(settings, 'shipping', true)).toBe(3900)
  })
})
