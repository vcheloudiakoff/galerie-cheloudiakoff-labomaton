import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const publicPages = ['/', '/artistes/poes', '/artistes/sven', '/artistes/poes/oeuvres/febrile', '/evenements/nove-memento-mori', '/galerie', '/artistes', '/editions', '/evenements', '/actualites', '/contact', '/labomaton', '/labomaton/comment-ca-marche', '/labomaton/panier']
const adminPages = ['', '/artistes', '/oeuvres', '/editions', '/evenements', '/actualites', '/medias', '/pages', '/pages/accueil', '/oeuvres/plusieurs', '/artistes/nouveau', '/messages', '/commandes', '/labomaton', '/waitlist', '/reglages']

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
  const title = page.locator('main h1')
  const first = await title.innerText()

  // Au clavier, puis en glissant dans les deux sens.
  await page.keyboard.press('ArrowRight')
  await expect(title).not.toHaveText(first)
  const second = await title.innerText()
  const box = (await page.getByLabel('Voir en plein écran').boundingBox())!
  const swipe = async (dx: number) => {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y, { steps: 5 })
    await page.mouse.up()
  }
  await swipe(100)
  await expect(title).toHaveText(first)
  await expect(page.getByRole('dialog')).toBeHidden()

  // Avant la première : la dernière, et inversement.
  await page.getByRole('button', { name: /précédente/i }).click()
  await expect(page.getByText('10 / 10')).toBeVisible()
  await swipe(-100)
  await expect(title).toHaveText(first)

  await page.getByLabel('Voir en plein écran').click()
  await page.getByRole('dialog').getByRole('button', { name: /suivante/i }).click()
  await expect(page.getByRole('dialog').getByText(second)).toBeVisible()
  await page.getByLabel('Fermer').click()
  await expect(title).toHaveText(second)
  // « Retour » ramène à l'artiste, pas à l'œuvre précédente.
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
  await page.route('**/api/admin/messages?*', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/admin/lab/photos/*', (route) => route.fulfill({ body: buffer, contentType: 'image/png' }))
  await page.evaluate(() => localStorage.setItem('token', 'x'))
  await page.goto('/admin/commandes')
  await page.getByRole('link', { name: /Client Test/ }).click()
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

test('labomaton : le mode d\'emploi suit le défilement et réagit aux choix', async ({ page }) => {
  await page.goto('/labomaton/comment-ca-marche')
  const stage = page.getByRole('img', { name: /^Étape/ })
  const pixels = async () => (await page.screenshot({ clip: (await stage.boundingBox())! })).toString('base64')
  const goTo = async (title: string, step: number) => {
    await page.getByRole('button', { name: `Étape ${step} : ${title}` }).click()
    await expect(page.getByRole('heading', { level: 2, name: title })).toBeInViewport({ ratio: 1 })
    // Fin du défilement et de l'animation : deux images identiques de suite.
    let last = ''
    await expect.poll(async () => {
      const [before, now] = [last, await pixels()]
      last = now
      return before === now
    }, { intervals: [250] }).toBe(true)
    await expect(stage).toHaveAccessibleName(new RegExp(`^Étape ${step} `))
  }
  // Un petit défilement suffit pour lire l'étape suivante.
  await goTo('Choisissez votre photo', 1)
  await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.25))
  await expect(page.getByRole('heading', { level: 2, name: 'Trouvez le bon format' })).toBeInViewport({ ratio: 1 })

  const seen = new Set<string>()
  const titles = ['Choisissez votre photo', 'Trouvez le bon format', 'Encadrez-la', 'Essayez-la au mur', 'Commandez', 'Nous imprimons', 'Nous emballons', 'Elle arrive chez vous']
  for (const [i, title] of titles.entries()) {
    await goTo(title, i + 1)
    seen.add(await pixels())
    if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/guide_${test.info().project.name}_${i + 1}.png` })
  }
  expect(seen.size).toBe(titles.length)

  const before = await pixels()
  await goTo('Commandez', 5)
  await expect(page.getByTestId('guide-total')).toContainText('Livraison')
  await page.getByRole('button', { name: 'Retrait à la galerie' }).click()
  await expect(page.getByTestId('guide-total')).toContainText('Gratuit')
  await goTo('À retirer à la galerie', 8)
  expect(await pixels()).not.toBe(before)

  await goTo('Encadrez-la', 3)
  const framed = await pixels()
  await page.getByRole('button', { name: 'Sans cadre' }).click()
  await expect.poll(pixels).not.toBe(framed)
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
  /** Bloque toute écriture : ces tests tournent sur les vraies données. */
  const readOnly = async (page: Page) => {
    const writes: string[] = []
    await page.route('**/api/admin/**', (route) => {
      if (route.request().method() === 'GET') return route.continue()
      writes.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      return route.fulfill({ status: 500, json: { error: 'bloqué' } })
    })
    return writes
  }
  const shot = async (page: Page, name: string) => {
    if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${test.info().project.name}_${name}.png` })
  }

  test('ouvrir, modifier et quitter un formulaire', async ({ page }) => {
    const writes = await readOnly(page)
    await page.goto('/admin/evenements')
    await page.getByRole('link', { name: /Nove/ }).click()
    await expect(page).toHaveURL(/evenements\/[0-9a-f-]{36}/)
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeInViewport()
    await shot(page, 'form')
    await page.getByLabel('Titre', { exact: true }).fill('Autre titre')
    await page.goBack()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('Autre titre')
    await page.goBack()
    await page.getByRole('button', { name: 'Quitter sans enregistrer' }).click()
    await expect(page.getByRole('link', { name: /Nove/ })).toBeVisible()
    expect(writes).toEqual([])
  })

  test('retrouver sa place, ses filtres et choisir une image', async ({ page }) => {
    const writes = await readOnly(page)
    await page.goto('/admin/oeuvres')
    const row = page.getByRole('main').getByRole('listitem').nth(40).getByRole('link')
    await row.scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => window.scrollY)
    await row.click()
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeInViewport()
    await shot(page, 'oeuvre')
    await page.getByRole('main').getByRole('link', { name: 'Œuvres' }).click()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before - 200)

    await page.getByLabel('Filtrer par artiste').selectOption({ label: 'Poes' })
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(10)
    await page.getByRole('link', { name: 'Nouvelle œuvre' }).click()
    await expect(page.getByLabel('Artiste', { exact: true }).locator('option:checked')).toHaveText('Poes')
    await page.getByRole('button', { name: 'Ajouter ou déposer' }).click()
    await page.getByRole('dialog').locator('button[aria-pressed]').nth(1).click()
    await page.getByRole('dialog').locator('button[aria-pressed]').nth(0).click()
    await shot(page, 'bibliotheque')
    await page.getByRole('button', { name: 'Valider (2)' }).click()
    await expect(page.getByLabel("Retirer l'image")).toHaveCount(2)
    await shot(page, 'nouvelle')
    expect(writes).toEqual([])
  })

  test("supprimer une image demande d'abord où elle est utilisée", async ({ page }) => {
    const writes = await readOnly(page)
    await page.goto('/admin/medias')
    await page.getByLabel('Rechercher').fill('memento')
    await page.getByRole('main').getByRole('button', { name: /Memento/ }).first().click()
    await expect(page.getByRole('link', { name: /Nove/ })).toBeVisible()
    await shot(page, 'image')
    await page.getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Nove')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(writes).toEqual([])
  })

  test('messages et commandes : la liste puis le détail', async ({ page }) => {
    const message = { id: 'c1', name: 'Zoé Martin', email: 'zoe@example.com', message: "Bonjour,\nl'œuvre Papillon est-elle disponible ?", created_at: '2026-01-01T10:00:00Z' }
    await page.route('**/api/admin/messages?*', (route) => route.fulfill({ json: [{ ...message, status: 'new' }] }))
    await page.route('**/api/admin/messages/c1/status', (route) => route.fulfill({ json: { ...message, status: 'read' } }))
    const order = {
      id: 'o1', number: 7, token: 't', name: 'Client Test', email: 'c@example.com', phone: '0600000000', delivery: 'shipping', address: '1 rue du Test',
      postal_code: '90000', city: 'Belfort', note: 'Merci', status: 'new', items: [], items_cents: 13600, shipping_cents: 3900, total_cents: 17500, created_at: '2026-01-01T10:00:00Z',
    }
    await page.route('**/api/admin/lab/orders?*', (route) => route.fulfill({ json: [order] }))
    await page.goto('/admin')
    await expect(page.getByRole('link', { name: /Commande de Client Test/ })).toBeVisible()
    await shot(page, 'accueil')
    await page.getByRole('link', { name: /Message de Zoé/ }).click()
    await expect(page.getByRole('link', { name: 'Répondre' })).toBeInViewport()
    await shot(page, 'message')
    await page.goto('/admin/commandes')
    await page.getByRole('link', { name: /Client Test/ }).click()
    await expect(page.getByRole('button', { name: 'Confirmer la commande' })).toBeInViewport()
    await shot(page, 'commande')
  })

  for (const path of adminPages) test(`admin ${path || '/'}`, ({ page }) => check(page, `/admin${path}`))
})
