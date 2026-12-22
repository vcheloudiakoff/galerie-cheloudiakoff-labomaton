import { describe, expect, it } from 'vitest'
import { facing, findSegments, focalFromExif, planeFromQuad, planesFromSegments, project, quadFor, tilt, unproject, wallScale, type Plane } from '@/lib/wallPlane'

const photo = { width: 600, height: 800 }
const f = 600
const rad = Math.PI / 180

/** Mur tourné de `yaw` et photographié en levant l'appareil de `pitch` degrés. */
function wall(yaw: number, pitch: number): Plane {
  const [cy, sy, cp, sp] = [Math.cos(yaw * rad), Math.sin(yaw * rad), Math.cos(pitch * rad), Math.sin(pitch * rad)]
  return { right: [cy, sy * sp, sy * cp], down: [0, cp, -sp], f }
}
const angleBetween = (a: Plane, b: Plane) =>
  Math.max(...(['right', 'down'] as const).map((k) => {
    const cos = a[k].reduce((sum, value, i) => sum + value * b[k][i], 0)
    return Math.acos(Math.min(1, cos)) / rad
  }))

describe('orientation du mur', () => {
  it('va et vient entre le mur et la photo', () => {
    const plane = wall(30, 15)
    for (const point of [{ x: 0, y: 0 }, { x: 180, y: -120 }, { x: -150, y: 200 }]) {
      const back = unproject(plane, photo, project(plane, photo, point)!)!
      expect(back.x).toBeCloseTo(point.x)
      expect(back.y).toBeCloseTo(point.y)
    }
  })

  it('retrouve un mur de biais avec les quatre coins', () => {
    for (const plane of [facing(f), wall(35, 0), wall(-25, 18)]) {
      expect(angleBetween(planeFromQuad(quadFor(plane, photo), photo, f)!, plane)).toBeLessThan(0.01)
    }
  })

  it("mesure la même échelle partout sur un mur de biais", () => {
    const plane = wall(35, 10)
    const at = (x: number, y: number) => project(plane, photo, { x, y })!
    expect(wallScale(plane, photo, [at(-150, 0), at(-50, 0)], 500)).toBeCloseTo(0.2)
    expect(wallScale(plane, photo, [at(100, 50), at(100, 150)], 500)).toBeCloseTo(0.2)
    expect(wallScale(plane, photo, [at(0, 0), at(0, 0)], 500)).toBeNull()
    expect(wallScale(plane, photo, [at(0, 0), at(0, 90)], NaN)).toBeNull()
    expect(wallScale(plane, photo, [at(0, 0), at(0, 90)], 0)).toBeNull()
  })

  it("détecte l'angle dans une image, avec des cadres accrochés au mur", () => {
    for (const [yaw, pitch] of [[0, 0], [28, 0], [-32, 0], [22, 16], [-20, -12]]) {
      const plane = wall(yaw, pitch)
      const gray = new Float32Array(photo.width * photo.height)
      const frames = [[-190, -150, -60, 40], [20, -170, 160, -40], [40, 40, 190, 210]]
      // Bords lissés (4 × 4 points par pixel), comme sur une vraie photo.
      for (let i = 0; i < gray.length; i++) {
        let dark = 0
        for (let k = 0; k < 16; k++) {
          const x = (i % photo.width) + ((k % 4) + 0.5) / 4
          const y = Math.floor(i / photo.width) + (Math.floor(k / 4) + 0.5) / 4
          const on = unproject(plane, photo, { x, y })
          if (on && frames.some(([x1, y1, x2, y2]) => on.x > x1 && on.x < x2 && on.y > y1 && on.y < y2)) dark++
        }
        gray[i] = 180 - 7.5 * dark
      }
      const [found] = planesFromSegments(findSegments(gray, photo.width, photo.height), photo, f)
      expect(angleBetween(found, plane), `lacet ${yaw}, tangage ${pitch}`).toBeLessThan(3)
      expect(Math.abs(tilt(found) - tilt(plane))).toBeLessThan(3)
    }
  }, 20_000)

  it('ne trouve rien sur un mur uni', () => {
    const gray = new Float32Array(photo.width * photo.height).fill(150)
    expect(planesFromSegments(findSegments(gray, photo.width, photo.height), photo, f)).toEqual([])
  })

  it('ignore un fichier sans données de focale', async () => {
    expect(await focalFromExif(new Blob(['pas une photo']))).toBeUndefined()
  })
})
