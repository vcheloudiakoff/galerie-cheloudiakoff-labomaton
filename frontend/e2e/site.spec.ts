import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const publicPages = ['/', '/artistes/poes', '/artistes/sven', '/artistes/poes/oeuvres/febrile', '/evenements/nove-memento-mori', '/galerie', '/artistes', '/editions', '/evenements', '/actualites', '/contact', '/labomaton', '/labomaton/panier']
const adminPages = ['', '/artistes', '/oeuvres', '/editions', '/evenements', '/actualites', '/medias', '/pages', '/messages', '/commandes', '/labomaton', '/waitlist']

/** Vérifie : pas d'erreur JS, pas de réponse en échec, pas d'image cassée, pas de débordement. */
async function check(page: Page, path: string) {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(`erreur JS : ${e.message}`))
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`))
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading').first()).toBeVisible()

  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.src),
  }))
  expect(layout.broken, 'images cassées').toEqual([])
  expect(layout.overflow, 'débordement horizontal').toBeLessThanOrEqual(0)
  expect(problems).toEqual([])
  if (process.env.SCREENSHOTS) {
    const name = `${test.info().project.name}${path.replace(/\//g, '_')}`
    await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` })
  }
}

for (const path of publicPages) test(`public ${path}`, ({ page }) => check(page, path))

test('chaque artiste publié a une page qui fonctionne', async ({ page, request }) => {
  test.setTimeout(90_000)
  const artists = await (await request.get('/api/public/artists')).json()
  for (const { slug, name } of artists) {
    const response = await request.get(`/api/public/artists/${slug}`)
    expect(response.ok(), name).toBe(true)
    await page.goto(`/artistes/${slug}`)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  }
})

test('artiste, œuvre, agrandissement', async ({ page }) => {
  await page.goto('/artistes')
  await page.locator('main a[href^="/artistes/"]').filter({ hasText: 'Poes' }).click()
  await page.locator('main a[href*="/oeuvres/"]').first().click()
  await expect(page).toHaveURL(/\/oeuvres\//)
  await page.locator('main .cursor-zoom-in').click()
  await page.getByLabel('Fermer').click()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Poes' })).toBeVisible()
})

test('labomaton : photo, cadre, panier (sans rien enregistrer)', async ({ page }) => {
  await page.route('**/api/public/lab/catalog', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), open: true } })
  })
  await page.route('**/api/public/lab/photos', (route) =>
    route.fulfill({ json: { id: 'photo-test', filename: 'test.png', width: 3000, height: 2000 } })
  )
  await page.goto('/labomaton/creer')
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2000
    const ctx = canvas.getContext('2d')!
    const colors = ctx.createLinearGradient(0, 0, 3000, 2000)
    colors.addColorStop(0, '#e63946')
    colors.addColorStop(1, '#1d3557')
    ctx.fillStyle = colors
    ctx.fillRect(0, 0, 3000, 2000)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByLabel('Votre photo').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })

  // Paysage 3:2 : 40 × 60 proposé d'office, 100 × 150 impossible.
  await expect(page.getByRole('button', { name: '60 × 40' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '150 × 100' })).toBeDisabled()
  await expect(page.getByText(/Votre photo fait 3\s000 × 2\s000 pixels/)).toBeVisible()

  const scene = page.getByRole('img', { name: /Faites glisser/ })
  const pixels = () => scene.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  await page.getByRole('button', { name: /Scandic/ }).click()
  await page.getByLabel('Passe-partout blanc').click()
  await page.getByRole('button', { name: '50 × 50' }).click()
  await page.waitForTimeout(100)
  const before = await pixels()
  await scene.scrollIntoViewIfNeeded()
  const box = (await scene.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(pixels, { message: 'la photo suit la souris' }).not.toBe(before)

  await page.getByLabel('Plus').click()
  await page.getByRole('button', { name: 'Ajouter au panier' }).click()
  await page.getByRole('link', { name: /voir le panier/ }).click()
  await expect(page.getByText('Tirage 50 × 50 cm')).toBeVisible()
  await expect(page.getByText(/Scandic.*passe-partout/)).toBeVisible()
  await expect(page.getByRole('img', { name: /Aperçu/ })).toBeVisible()
})

test('labomaton : pivoter la photo, jusqu\'au fichier à imprimer', async ({ page }) => {
  await page.route('**/api/public/lab/catalog', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), open: true } })
  })
  await page.route('**/api/public/lab/photos', (route) =>
    route.fulfill({ json: { id: 'photo-test', filename: 'a.png', width: 3000, height: 2000 } })
  )
  await page.goto('/labomaton/creer')
  // Moitié gauche rouge, moitié droite bleue : après un quart de tour, le rouge est en haut.
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2000
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 1500, 2000)
    ctx.fillStyle = '#0000ff'
    ctx.fillRect(1500, 0, 1500, 2000)
    return canvas.toDataURL().split(',')[1]
  })
  const buffer = Buffer.from(data, 'base64')
  await page.getByLabel('Votre photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer })
  await expect(page.getByRole('button', { name: '60 × 40' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Pivoter la photo' }).click()
  await expect(page.getByRole('button', { name: '40 × 60' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Ajouter au panier' }).click()
  await page.getByRole('link', { name: /voir le panier/ }).click()
  await expect(page.getByText('Tirage 40 × 60 cm')).toBeVisible()
  const item = await page.evaluate(() => JSON.parse(localStorage.getItem('labomaton-panier')!)[0])
  expect(item.rotation).toBe(90)

  // Côté admin, avec cette photo et ce cadrage.
  const order = {
    id: 'o1', number: 1, token: 't', name: 'Client Test', email: 'c@example.com', phone: null, delivery: 'pickup', address: null,
    postal_code: null, city: null, note: null, status: 'new', items_cents: 100, shipping_cents: 0, total_cents: 100,
    created_at: '2026-01-01T10:00:00Z',
    items: [{ photo_id: 'p', filename: 'a.png', width_mm: 400, height_mm: 600, paper: 'Papier', frame: null, mat_mm: 0, rotation: item.rotation, crop: item.crop, dpi: 127, quantity: 1, unit_cents: 100 }],
  }
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { id: 'u', email: 'a@example.com', role: 'admin' } }))
  await page.route('**/api/admin/lab/orders?*', (route) => route.fulfill({ json: [order] }))
  await page.route('**/api/admin/lab/photos/*', (route) => route.fulfill({ body: buffer, contentType: 'image/png' }))
  await page.evaluate(() => localStorage.setItem('token', 'x'))
  await page.goto('/admin/commandes')
  await page.getByRole('button', { name: /Client Test/ }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Fichier à imprimer' }).click()])
  const file = readFileSync((await download.path())!).toString('base64')
  const printed = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const at = (y: number) => [...ctx.getImageData(image.width / 2, y, 1, 1).data]
    return { size: [image.width, image.height], top: at(100), bottom: at(image.height - 100) }
  }, file)
  expect(printed.size).toEqual([2000, 3000])
  expect(printed.top[0]).toBeGreaterThan(200)
  expect(printed.bottom[2]).toBeGreaterThan(200)
})

test('labomaton : mon mur, à la bonne échelle, sans envoi de la photo du mur', async ({ page }) => {
  const uploads: string[] = []
  await page.route('**/api/public/lab/catalog', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), open: true } })
  })
  await page.route('**/api/public/lab/photos', (route) => {
    uploads.push(route.request().postData()?.match(/filename="(.*?)"/)?.[1] ?? '?')
    return route.fulfill({ json: { id: 'photo-test', filename: 'rouge.png', width: 3000, height: 2000 } })
  })
  await page.goto('/labomaton/creer')
  const plain = async (name: string, color: string, width: number, height: number) => ({
    name,
    mimeType: 'image/png',
    buffer: Buffer.from(
      await page.evaluate(([c, w, h]) => {
        const canvas = document.createElement('canvas')
        canvas.width = Number(w)
        canvas.height = Number(h)
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = String(c)
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        return canvas.toDataURL().split(',')[1]
      }, [color, width, height] as const),
      'base64'
    ),
  })
  await page.getByLabel('Votre photo').setInputFiles(await plain('rouge.png', '#ff0000', 3000, 2000))
  await page.getByRole('button', { name: 'Sans cadre' }).click()
  await page.getByLabel('Photo de votre mur').setInputFiles(await plain('mur.png', '#d0d0d0', 1000, 1000))

  await expect(page.getByText(/pas trouvé l'angle/)).toBeVisible()
  await page.getByRole('button', { name: 'Oui, continuer' }).click()

  // Les repères sont d'office à 30 % de la hauteur : on déclare 150 cm, le mur fait donc 5 m.
  await page.getByLabel('Objet de référence').selectOption({ label: 'Autre objet mesuré' })
  await expect(page.getByRole('button', { name: 'Voir sur mon mur' })).toBeDisabled()
  await page.getByLabel("Taille de l'objet en cm").fill('150')
  await page.getByRole('button', { name: 'Voir sur mon mur' }).click()

  const scene = page.getByRole('img', { name: /le tirage pour le placer/ })
  const red = () =>
    scene.evaluate((canvas: HTMLCanvasElement) => {
      const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let [left, right] = [width, 0]
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 180 && data[i + 1] < 90) {
          const x = (i / 4) % width
          left = Math.min(left, x)
          right = Math.max(right, x)
        }
      }
      return { left, size: (right - left + 1) / Math.min(width, height) }
    })
  // Tirage de 60 cm sur 5 m : 12 % de la largeur du mur.
  await expect.poll(async () => (await red()).size).toBeGreaterThan(0.11)
  const before = await red()
  expect(before.size).toBeLessThan(0.13)

  // Un coin déplacé incline le mur : le bord gauche du tirage devient plus haut que le droit.
  const sides = () =>
    scene.evaluate((canvas: HTMLCanvasElement) => {
      const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const heights = new Map<number, number>()
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 150 && data[i + 1] < 90) heights.set((i / 4) % width, (heights.get((i / 4) % width) ?? 0) + 1)
      }
      const columns = [...heights.keys()].sort((a, b) => a - b)
      return heights.get(columns[4])! / heights.get(columns[columns.length - 5])!
    })
  expect(await sides()).toBeCloseTo(1, 1)
  await page.getByRole('button', { name: 'Régler le mur' }).click()
  for (const [corner, key] of [['Coin 2', 'ArrowDown'], ['Coin 3', 'ArrowUp']]) {
    await page.getByLabel(corner).focus()
    for (let i = 0; i < 16; i++) await page.keyboard.press(key)
  }
  await page.getByRole('button', { name: 'Oui, continuer' }).click()
  await page.getByLabel('Objet de référence').selectOption({ label: 'Autre objet mesuré' })
  await page.getByLabel("Taille de l'objet en cm").fill('60')
  await page.getByRole('button', { name: 'Voir sur mon mur' }).click()
  await expect.poll(sides).toBeGreaterThan(1.08)

  const start = (await red()).left
  await scene.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await red()).left).toBeGreaterThan(start)
  expect(uploads).toEqual(['rouge.png'])
})

test.describe('admin', () => {
  test.beforeEach(async ({ page, request }) => {
    const env = (key: string) =>
      process.env[key] ?? readFileSync('../backend/.env', 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'))![1].trim()
    const login = await request.post('/api/auth/login', {
      data: { email: env('ADMIN_EMAIL'), password: env('ADMIN_PASSWORD') },
    })
    expect(login.ok(), 'connexion admin').toBe(true)
    const { token } = await login.json()
    await page.addInitScript((t) => localStorage.setItem('token', t), token)
  })
  test('formulaire de modification', async ({ page }) => {
    await page.goto('/admin/evenements')
    await page.getByLabel('Modifier').first().click()
    await expect(page.getByText('Enregistrer')).toBeVisible()
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SCREENSHOTS}/${test.info().project.name}_form.png` })
    }
    await page.getByText('Annuler').click()
    await expect(page.getByLabel('Modifier').first()).toBeVisible()
  })

  for (const path of adminPages) test(`admin ${path || '/'}`, ({ page }) => check(page, `/admin${path}`))
})
