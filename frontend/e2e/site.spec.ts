import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const publicPages = ['/', '/artistes/poes', '/artistes/sven', '/artistes/poes/oeuvres/febrile', '/evenements/nove-memento-mori', '/galerie', '/artistes', '/editions', '/evenements', '/actualites', '/contact', '/labomaton']
const adminPages = ['', '/artistes', '/oeuvres', '/editions', '/evenements', '/actualites', '/medias', '/pages', '/messages', '/waitlist']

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
