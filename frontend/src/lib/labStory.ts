/** Scènes du mode d'emploi : tout se dessine d'après l'avancement `p` du défilement (0 à 7). */
import type { Crop, LabFrame, LabPaper, Size } from './lab'
import {
  drawFrame, drawPrint, drawWall, EYE_LEVEL, FLOOR, outerSize, ROOM, type Picture, type Rect, type SceneSpec,
} from './labScene'

export type Story = {
  picture: Picture | null
  logo: Picture | null
  crop: Crop
  print: Size
  frame: LabFrame | null
  mat: number
  finish: LabPaper['finish']
  wall: string
  delivery: 'pickup' | 'shipping'
}
type Ctx = CanvasRenderingContext2D

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Part accomplie de `t` entre `from` et `to`, adoucie. */
const span = (t: number, from: number, to: number) => smooth((t - from) / (to - from))
/** Avancement de l'étape `step` : elle se joue juste avant que son texte soit au centre. */
export const phase = (p: number, step: number) => clamp((p - step + 0.75) / 0.65)

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

function softShadow(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, 'rgba(0,0,0,0.28)')
  shade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(w / 2, h / 2)
  ctx.fillStyle = shade
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function atelier(ctx: Ctx, W: number, H: number, ground: number) {
  ctx.fillStyle = '#edebe7'
  ctx.fillRect(0, 0, W, ground)
  const floor = ctx.createLinearGradient(0, ground, 0, H)
  floor.addColorStop(0, '#cbc6bd')
  floor.addColorStop(1, '#ddd9d2')
  ctx.fillStyle = floor
  ctx.fillRect(0, ground, W, H - ground)
}

/** Étapes 1 à 5 : une seule pièce, dans laquelle la caméra recule. */
function drawRoom(ctx: Ctx, W: number, H: number, p: number, story: Story) {
  const [lift, grow, dress, back] = [phase(p, 1), phase(p, 1), phase(p, 2), smooth(phase(p, 3))]
  const mm = H / ROOM
  const size = outerSize(story)
  const start = Math.min(200, story.print.width)
  const sheet = {
    width: lerp(start, story.print.width, span(grow, 0.45, 1)),
    height: lerp((start * story.print.height) / story.print.width, story.print.height, span(grow, 0.45, 1)),
  }

  // De près, le tirage encadré occupe les trois quarts de la scène ; à la fin, la pièce entière.
  const close = Math.min((W * 0.74) / (size.w * mm), (H * 0.74) / (size.h * mm))
  const zoom = Math.exp(lerp(Math.log(Math.max(1, close)), 0, back))
  const center = H - (FLOOR + EYE_LEVEL) * mm
  const nearness = close > 1 ? (1 - 1 / zoom) / (1 - 1 / close) : 0

  ctx.fillStyle = story.wall
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W / 2, lerp(center, H * 0.48, nearness))
  ctx.scale(zoom, zoom)
  ctx.translate(-W / 2, -center)
  drawWall(ctx, W, H, { wall: story.wall, view: 'room' })

  const centered = (w: number, h: number): Rect => ({
    x: W / 2 - (w * mm) / 2, y: center - (h * mm) / 2, w: w * mm, h: h * mm,
  })
  const spec: SceneSpec = { ...story, print: sheet, view: 'room' }
  const bare = { ...spec, frame: null }

  if (lift < 1) {
    // Le téléphone, puis la photo qui en sort.
    const out = span(lift, 0, 0.5)
    const tall = (H * 0.72) / zoom
    const wide = tall * 0.49
    ctx.save()
    ctx.globalAlpha = 1 - span(lift, 0.2, 0.55)
    ctx.translate(0, (out * H * 0.5) / zoom)
    const [x, y] = [W / 2 - wide / 2, center - tall / 2]
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 30 * ctx.getTransform().a / zoom
    ctx.shadowOffsetY = 14 * ctx.getTransform().a / zoom
    box(ctx, x, y, wide, tall, wide * 0.13, '#17171a')
    ctx.shadowColor = 'transparent'
    box(ctx, x + wide * 0.035, y + wide * 0.035, wide * 0.93, tall - wide * 0.07, wide * 0.1, '#000')
    box(ctx, W / 2 - wide * 0.13, y + wide * 0.08, wide * 0.26, wide * 0.055, wide * 0.03, '#17171a')
    ctx.beginPath()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = wide * 0.012
    ctx.arc(W / 2, y + tall - wide * 0.24, wide * 0.075, 0, 7)
    ctx.stroke()
    ctx.restore()
    const from = centered((wide * 0.93) / mm, (wide * 0.93 * sheet.height) / sheet.width / mm)
    const to = centered(sheet.width, sheet.height)
    const rect: Rect = {
      x: lerp(from.x, to.x, out), y: lerp(from.y, to.y, out), w: lerp(from.w, to.w, out), h: lerp(from.h, to.h, out),
    }
    drawPrint(ctx, rect, rect.w / sheet.width, bare)
  } else if (!story.frame || dress === 0) {
    drawPrint(ctx, centered(sheet.width, sheet.height), mm, bare)
  } else {
    const finished = span(dress, 0.82, 1)
    const outer = centered(size.w, size.h)
    if (finished < 1) {
      drawPrint(ctx, centered(sheet.width, sheet.height), mm, bare)
      if (story.mat) {
        // Le passe-partout apparaît autour de la photo.
        const inner = centered(sheet.width, sheet.height)
        const board = centered(sheet.width + 2 * story.mat, sheet.height + 2 * story.mat)
        ctx.save()
        ctx.globalAlpha = span(dress, 0, 0.35)
        ctx.fillStyle = '#f8f6f1'
        ctx.beginPath()
        ctx.rect(board.x, board.y, board.w, board.h)
        ctx.rect(inner.x, inner.y, inner.w, inner.h)
        ctx.fill('evenodd')
        ctx.restore()
      }
      ctx.save()
      ctx.globalAlpha = span(dress, 0.1, 0.4)
      drawFrame(ctx, outer, story.frame.width_mm * mm, story.frame, ((1 - span(dress, 0.15, 0.82)) * W * 0.3) / zoom)
      ctx.restore()
    }
    if (finished > 0) {
      ctx.save()
      ctx.globalAlpha = finished
      drawPrint(ctx, outer, mm, spec)
      ctx.restore()
    }
  }
  ctx.restore()

  // Les dimensions, pendant l'étape du format.
  const label = span(p, 0.75, 0.92) * (1 - span(p, 1.25, 1.4))
  if (label > 0) {
    const text = `${Math.round(sheet.width / 10)} × ${Math.round(sheet.height / 10)} cm`
    const y = H * 0.48 + (sheet.height * mm * zoom) / 2 + 30
    ctx.save()
    ctx.globalAlpha = label
    ctx.font = '500 16px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const width = ctx.measureText(text).width + 28
    box(ctx, W / 2 - width / 2, y - 16, width, 32, 16, '#100f15')
    ctx.fillStyle = '#fff'
    ctx.fillText(text, W / 2, y + 1)
    ctx.restore()
  }
}

/** Étape 6 : le tirage sort de l'imprimante grand format. */
function drawPrinter(ctx: Ctx, W: number, H: number, t: number, story: Story) {
  const ground = H * 0.86
  atelier(ctx, W, H, ground)
  const w = Math.min(W * 0.8, H * 1.05)
  const [x, y, h] = [W / 2 - w / 2, H * 0.2, w * 0.17]
  softShadow(ctx, W / 2, ground + 8, w * 1.05, 40)
  for (const leg of [x + w * 0.07, x + w * 0.9]) {
    box(ctx, leg, y + h * 0.8, w * 0.03, ground - y - h * 0.8, 2, '#3b3b40')
    box(ctx, leg - w * 0.035, ground - 6, w * 0.1, 10, 4, '#2a2a2e')
  }
  // Le papier, derrière le capot : il descend au fil de l'impression.
  const paper = Math.min(w * 0.46, ((H * 0.56) * story.print.width) / story.print.height)
  const tall = (paper * story.print.height) / story.print.width
  const out = tall * lerp(0.08, 1, smooth(t))
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, y + h * 0.78, W, H)
  ctx.clip()
  drawPrint(ctx, { x: W / 2 - paper / 2, y: y + h * 0.78 + out - tall, w: paper, h: tall }, paper / story.print.width, {
    ...story, frame: null, view: 'close',
  })
  ctx.restore()
  const shell = ctx.createLinearGradient(0, y, 0, y + h)
  shell.addColorStop(0, '#46464c')
  shell.addColorStop(0.35, '#2b2b30')
  shell.addColorStop(1, '#1b1b1f')
  box(ctx, x, y, w, h, h * 0.16, shell)
  box(ctx, x + w * 0.16, y + h * 0.72, w * 0.68, h * 0.12, 3, '#0c0c0e')
  box(ctx, x + w * 0.86, y + h * 0.2, w * 0.1, h * 0.36, 3, '#101014')
  box(ctx, x + w * 0.87, y + h * 0.27, w * 0.08 * Math.max(0.05, t), h * 0.07, 2, '#7fd1a0')
  // La tête d'impression va et vient tant que le papier avance.
  const head = W / 2 + Math.sin(t * 40) * paper * 0.42
  box(ctx, head - w * 0.03, y + h * 0.6, w * 0.06, h * 0.2, 2, '#5a5a62')
}

/** Étape 7 : le tirage encadré descend dans son carton, qui se ferme. */
function drawParcel(ctx: Ctx, W: number, H: number, t: number, story: Story) {
  const ground = H * 0.84
  atelier(ctx, W, H, ground)
  const size = outerSize(story)
  const scale = Math.min((W * 0.5) / size.w, (H * 0.42) / size.h)
  const [aw, ah] = [size.w * scale, size.h * scale]
  const [w, h] = [aw + 44, ah + 26]
  const [x, y] = [W / 2 - w / 2, ground - h + 14]
  softShadow(ctx, W / 2, ground + 14, w * 1.3, 46)
  box(ctx, x + 6, y - 6, w - 12, 14, 0, '#8d6d49')

  const down = span(t, 0.05, 0.6)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, y + 4)
  ctx.clip()
  const top = lerp(y - ah - H * 0.04, y + 16, down)
  drawPrint(ctx, { x: W / 2 - aw / 2, y: top, w: aw, h: ah }, scale, { ...story, view: 'close' })
  ctx.restore()

  const card = ctx.createLinearGradient(x, 0, x + w, 0)
  card.addColorStop(0, '#cfab7f')
  card.addColorStop(1, '#bd976a')
  box(ctx, x, y, w, h, 2, card)
  // Deux rabats, ouverts vers l'extérieur puis repliés.
  const fold = span(t, 0.62, 0.85)
  const angle = lerp(-0.6, Math.PI, fold)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(side < 0 ? x : x + w, y)
    ctx.scale(side, 1)
    ctx.fillStyle = fold > 0.5 ? '#d8b68c' : '#b08a5e'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    const [fx, fy] = [Math.cos(angle) * (w / 2), -Math.abs(Math.sin(angle)) * w * 0.22]
    ctx.lineTo(fx, fy)
    ctx.lineTo(fx, fy + 6)
    ctx.lineTo(0, 7)
    ctx.fill()
    ctx.restore()
  }
  const tape = span(t, 0.85, 1)
  if (tape > 0) {
    ctx.fillStyle = 'rgba(245,232,205,0.85)'
    ctx.fillRect(W / 2 - 14, y, 28, h * 0.3 * tape)
    ctx.save()
    ctx.globalAlpha = tape
    box(ctx, x + w * 0.58, y + h * 0.5, w * 0.32, h * 0.26, 2, '#fff')
    ctx.fillStyle = '#100f15'
    for (let i = 0; i < 9; i++) ctx.fillRect(x + w * (0.61 + i * 0.028), y + h * 0.54, 1 + (i % 3), h * 0.1)
    ctx.fillRect(x + w * 0.61, y + h * 0.68, w * 0.2, 2)
    ctx.fillRect(x + w * 0.61, y + h * 0.71, w * 0.14, 2)
    ctx.restore()
  }
}

function drawGallery(ctx: Ctx, x: number, ground: number, w: number, h: number, logo: Picture | null) {
  box(ctx, x, ground - h, w, h, 0, '#8c5a44')
  ctx.strokeStyle = 'rgba(0,0,0,0.10)'
  ctx.lineWidth = 1
  for (let y = ground - h + 9; y < ground; y += 9) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + w, y)
    ctx.stroke()
  }
  box(ctx, x - w * 0.03, ground - h - 6, w * 1.06, 12, 1, '#5e3b2c')
  // Grandes fenêtres cintrées, comme à la brasserie.
  for (const at of [0.1, 0.4]) {
    const [wx, ww, wh] = [x + w * at, w * 0.22, h * 0.56]
    const wy = ground - h * 0.16 - wh
    ctx.fillStyle = '#ffe3a8'
    ctx.beginPath()
    ctx.moveTo(wx, wy + wh)
    ctx.lineTo(wx, wy + ww / 2)
    ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0)
    ctx.lineTo(wx + ww, wy + wh)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#2d2320'
    ctx.lineWidth = Math.max(1.5, w * 0.012)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(wx + ww / 2, wy)
    ctx.lineTo(wx + ww / 2, wy + wh)
    for (const k of [0.4, 0.7]) {
      ctx.moveTo(wx, wy + wh * k)
      ctx.lineTo(wx + ww, wy + wh * k)
    }
    ctx.stroke()
  }
  box(ctx, x + w * 0.72, ground - h * 0.5, w * 0.18, h * 0.5, 0, '#2d2320')
  const mark = w * 0.18
  box(ctx, x + w * 0.72, ground - h * 0.88, mark, mark, 0, '#100f15')
  if (logo) ctx.drawImage(logo, x + w * 0.72, ground - h * 0.88, mark, mark)
}

function drawHouse(ctx: Ctx, x: number, ground: number, w: number, h: number, lit: number) {
  box(ctx, x, ground - h, w, h, 0, '#f4f1ea')
  ctx.fillStyle = '#4b4f58'
  ctx.beginPath()
  ctx.moveTo(x - w * 0.08, ground - h)
  ctx.lineTo(x + w / 2, ground - h * 1.55)
  ctx.lineTo(x + w * 1.08, ground - h)
  ctx.fill()
  box(ctx, x + w * 0.14, ground - h * 0.52, w * 0.24, h * 0.52, 2, '#7a4a36')
  for (const [wx, wy] of [[0.55, 0.72], [0.55, 0.36]]) {
    box(ctx, x + w * wx, ground - h * wy - h * 0.1, w * 0.28, h * 0.24, 1, '#5d6673')
    ctx.save()
    ctx.globalAlpha = lit
    box(ctx, x + w * wx, ground - h * wy - h * 0.1, w * 0.28, h * 0.24, 1, '#ffe3a8')
    ctx.restore()
  }
}

function drawVan(ctx: Ctx, x: number, ground: number, w: number) {
  const h = w * 0.46
  const base = ground - w * 0.07
  softShadow(ctx, x + w / 2, ground + 2, w * 1.1, w * 0.1)
  box(ctx, x, base - h, w * 0.68, h, w * 0.03, '#100f15')
  ctx.fillStyle = '#100f15'
  ctx.beginPath()
  ctx.moveTo(x + w * 0.66, base - h * 0.82)
  ctx.lineTo(x + w * 0.82, base - h * 0.82)
  ctx.lineTo(x + w * 0.94, base - h * 0.42)
  ctx.lineTo(x + w, base - h * 0.34)
  ctx.lineTo(x + w, base)
  ctx.lineTo(x + w * 0.66, base)
  ctx.fill()
  ctx.fillStyle = '#b9cbd6'
  ctx.beginPath()
  ctx.moveTo(x + w * 0.72, base - h * 0.74)
  ctx.lineTo(x + w * 0.81, base - h * 0.74)
  ctx.lineTo(x + w * 0.9, base - h * 0.42)
  ctx.lineTo(x + w * 0.72, base - h * 0.42)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = `${w * 0.095}px "Playfair Display", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Labomaton', x + w * 0.34, base - h * 0.52)
  for (const at of [0.2, 0.8]) {
    ctx.save()
    ctx.translate(x + w * at, base)
    ctx.rotate(x / (w * 0.075))
    ctx.fillStyle = '#26262a'
    ctx.beginPath()
    ctx.arc(0, 0, w * 0.075, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#b9babc'
    ctx.beginPath()
    ctx.arc(0, 0, w * 0.035, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#26262a'
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.fillRect(w * 0.01, -w * 0.005, w * 0.022, w * 0.01)
    }
    ctx.restore()
  }
}

function smallParcel(ctx: Ctx, x: number, ground: number, w: number) {
  softShadow(ctx, x + w / 2, ground + 1, w * 1.4, w * 0.25)
  box(ctx, x, ground - w * 1.25, w, w * 1.25, 1, '#c9a57a')
  ctx.fillStyle = 'rgba(245,232,205,0.9)'
  ctx.fillRect(x + w * 0.43, ground - w * 1.25, w * 0.14, w * 0.4)
}

/** Étape 8 : la camionnette va de la galerie à la maison, ou le colis attend à la galerie. */
function drawDelivery(ctx: Ctx, W: number, H: number, t: number, story: Story) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.75)
  sky.addColorStop(0, '#d9dee2')
  sky.addColorStop(1, '#f3ece1')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  const ground = H * 0.74
  ctx.fillStyle = '#c4beb4'
  ctx.fillRect(0, ground, W, H)
  ctx.fillStyle = '#6f6c69'
  ctx.fillRect(0, ground + H * 0.05, W, H * 0.13)
  ctx.fillStyle = '#e8e4dc'
  for (let x = W * 0.02; x < W; x += W * 0.11) ctx.fillRect(x, ground + H * 0.112, W * 0.055, 3)

  if (story.delivery === 'pickup') {
    const w = Math.min(W * 0.76, H * 0.8)
    drawGallery(ctx, W / 2 - w / 2, ground, w, w * 0.66, story.logo)
    const parcel = w * 0.12
    // Le colis sort de la porte.
    smallParcel(ctx, W / 2 - w / 2 + w * lerp(0.75, 0.56, span(t, 0.35, 1)), ground + H * 0.03, parcel * span(t, 0.25, 0.5) + 0.01)
    return
  }
  const g = Math.min(W * 0.4, H * 0.5)
  const m = Math.min(W * 0.24, H * 0.32)
  const arrived = span(t, 0.85, 1)
  drawGallery(ctx, W * 0.03, ground, g, g * 0.72, story.logo)
  drawHouse(ctx, W * 0.95 - m, ground, m, m * 0.9, arrived)
  if (arrived > 0) smallParcel(ctx, W * 0.95 - m * 0.92, ground + 2, m * 0.13 * arrived)
  const van = Math.min(W * 0.32, H * 0.36)
  drawVan(ctx, lerp(W * 0.04, W * 0.93 - m - van, span(t, 0.2, 0.9)), ground + H * 0.13, van)
}

/** Dessine le mode d'emploi à l'avancement `p`. */
export function drawStory(ctx: Ctx, W: number, H: number, p: number, story: Story) {
  const scenes: [number, (t: number) => void][] = [
    [0, () => drawRoom(ctx, W, H, p, story)],
    [5, (t) => drawPrinter(ctx, W, H, t, story)],
    [6, (t) => drawParcel(ctx, W, H, t, story)],
    [7, (t) => drawDelivery(ctx, W, H, t, story)],
  ]
  ctx.clearRect(0, 0, W, H)
  scenes.forEach(([step, draw], i) => {
    const enter = step ? span(phase(p, step), 0, 0.25) : 1
    const next = scenes[i + 1]
    const covered = next && phase(p, next[0]) >= 0.25
    if (enter === 0 || covered) return
    // La scène suivante monte et recouvre la précédente.
    ctx.save()
    if (enter < 1) {
      ctx.beginPath()
      ctx.rect(0, H * (1 - enter), W, H)
      ctx.clip()
      ctx.translate(0, H * (1 - enter) * 0.4)
    }
    draw(clamp((phase(p, step) - 0.2) / 0.8))
    ctx.restore()
  })
}
