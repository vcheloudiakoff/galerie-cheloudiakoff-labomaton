import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { catalog } from './labCatalog'

const common = { published: true, published_at: '2026-01-01T10:00:00Z', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-01-01T10:00:00Z' }
const media = { id: 'm1', filename: 'a.jpg', url: 'http://img/a.jpg', alt: 'Image test', artist_id: 'a1', artist_name: 'Alice', created_at: common.created_at }
const alice = { ...common, id: 'a1', name: 'Alice', slug: 'alice', bio_md: 'Bio Alice', portrait_media_id: 'm1', portrait: media }
const bruno = { ...common, id: 'a2', name: 'Bruno', slug: 'bruno', bio_md: 'Bio Bruno', portrait_media_id: null, portrait: null }
const artwork = { ...common, id: 'w1', artist_id: 'a1', title: 'Fébrile', slug: 'febrile', year: 2025, medium: 'Huile', dimensions: '10 x 10 cm', media: [media], artist_name: 'Alice', artist_slug: 'alice' }
const edition = { ...artwork, id: 'e1', title: 'Tirage', slug: 'tirage', edition_size: '10 ex.' }
const event = { ...common, id: 'v1', title: 'Expo test', slug: 'expo', start_at: '2020-01-01T10:00:00Z', end_at: null, location: 'Belfort', description_md: 'Texte expo', hero: media, artists: [alice] }
const post = { ...common, id: 'p1', title: 'Article test', slug: 'article', body_md: 'Corps article', hero: null }
const page = { key: 'galerie', title: 'La Galerie', body_md: 'Depuis 1989', hero: null, updated_at: common.created_at }
const message = { id: 'c1', name: 'Zoé', email: 'zoe@example.com', message: 'Bonjour', status: 'new', created_at: common.created_at }

const gallery = {
  street: '5 rue du Test', city: '90000 Belfort', email: 'galerie@example.com', phone: '+33 (0)3 00 00 00 00', days: 'Lundi',
  hours: '9h – 17h', appointment: '', instagram: '', facebook: 'https://facebook.com/x',
}

const labOrder = {
  id: 'o1', number: 7, token: 'jeton-suivi', name: 'Zoé', email: 'zoe@example.com', phone: null, delivery: 'pickup',
  address: null, postal_code: null, city: null, note: null, status: 'new', items: [], items_cents: 3000,
  shipping_cents: 0, total_cents: 3000, created_at: common.created_at,
}
const cartItem = {
  id: 'i1', photoId: 'ph1', filename: 'plage.jpg', thumb: '', formatId: '30x40', landscape: true, paperId: 'satin',
  frameId: null, mat: false, rotation: 90, crop: { x: 0, y: 0, w: 1, h: 1 }, quantity: 2,
}

const responses: Record<string, unknown> = {
  '/api/public/gallery': gallery,
  '/api/admin/gallery': gallery,
  '/api/auth/me': { id: 'u1', email: 'admin@example.com', role: 'admin' },
  '/api/public/home': { current_event: event, upcoming_events: [], featured_artists: [alice], latest_posts: [post] },
  '/api/public/artists': [alice, bruno],
  '/api/public/artists/alice': { ...alice, artworks: [artwork], editions: [edition] },
  '/api/public/editions': [edition],
  '/api/public/events': [event],
  '/api/public/events/expo': event,
  '/api/public/posts': [post],
  '/api/public/posts/article': post,
  '/api/public/pages/galerie': page,
  '/api/public/pages/accueil': { ...page, key: 'accueil', body_md: 'Phrase accueil', hero: media },
  '/api/public/contact': message,
  '/api/public/waitlist': { success: true, message: 'ok' },
  '/api/public/lab/catalog': catalog,
  '/api/public/lab/orders': labOrder,
  '/api/public/lab/orders/jeton-suivi': labOrder,
  '/api/admin/lab/catalog': catalog,
  '/api/admin/lab/orders': [labOrder],
  '/api/admin/artists': [alice, bruno],
  '/api/admin/artworks': [artwork],
  '/api/admin/editions': [edition],
  '/api/admin/events': [event],
  '/api/admin/posts': [post],
  '/api/admin/media': [media],
  '/api/admin/pages': [page],
  '/api/admin/messages': [message],
  '/api/admin/messages/c1/status': { ...message, status: 'read' },
  '/api/admin/lab/orders/o1/status': { ...labOrder, status: 'confirmed' },
  '/api/admin/waitlist': [{ id: 'l1', email: 'liste@example.com', source: null, created_at: common.created_at }],
}

let calls: { method: string; path: string; body?: Record<string, unknown>; auth?: string }[]
let failing: Record<string, number>

beforeEach(() => {
  calls = []
  failing = {}
  responses['/api/public/lab/catalog'] = catalog
  localStorage.clear()
  window.scrollTo = vi.fn() as never
  // Absent de jsdom, requis par les interrupteurs Radix.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  // Le routeur en crée à chaque navigation ; celui de Node refuse les signaux de jsdom.
  vi.stubGlobal('Request', class {
    url: string
    signal?: AbortSignal
    method = 'GET'
    constructor(url: string, init?: { signal?: AbortSignal }) {
      this.url = String(url)
      this.signal = init?.signal
    }
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.split('?')[0]
    const method = init.method ?? 'GET'
    calls.push({
      method,
      path,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      auth: (init.headers as Record<string, string>)?.Authorization,
    })
    if (path.endsWith('/export')) return new Response('email\n')
    const status = failing[`${method} ${path}`] ?? (method === 'GET' && !(path in responses) ? 404 : 200)
    return new Response(JSON.stringify(status === 200 ? responses[path] ?? {} : { error: 'x' }), { status })
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function open(path: string, admin = false) {
  if (admin) localStorage.setItem('token', 'jeton')
  return render(
    <HelmetProvider>
      <RouterProvider router={createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })} />
    </HelmetProvider>
  )
}

describe('pages publiques', () => {
  it.each([
    ['/', 'Expo test'],
    ['/', 'Phrase accueil'],
    ['/galerie', 'Depuis 1989'],
    ['/artistes', 'Bruno'],
    ['/artistes/alice', 'Fébrile'],
    ['/artistes/alice/oeuvres/febrile', '10 x 10 cm'],
    ['/editions', '10 ex.'],
    ['/evenements', 'En ce moment'],
    ['/evenements/expo', 'Texte expo'],
    ['/actualites', 'Article test'],
    ['/actualites/article', 'Corps article'],
    ['/contact', '5 rue du Test'],
    ['/labomaton', 'Créer mon tirage'],
    ['/labomaton/creer', 'Choisir une photo'],
    ['/labomaton/comment-ca-marche', 'Encadrez-la'],
    ['/labomaton/panier', 'Votre panier est vide'],
    ['/labomaton/commande/jeton-suivi', 'LAB-0007'],
    ['/labomaton/commande/inconnu', 'Commande introuvable'],
    ['/artistes/inconnu', 'Artiste introuvable'],
    ['/artistes/alice/oeuvres/inconnue', 'Œuvre introuvable'],
    ['/evenements/inconnu', 'Événement introuvable'],
    ['/actualites/inconnu', 'Article introuvable'],
    ['/nimporte-quoi', 'Page introuvable'],
  ])('%s affiche « %s »', async (path, text) => {
    open(path)
    const main = await screen.findByRole('main')
    expect((await within(main).findAllByText(text, { exact: false })).length).toBeGreaterThan(0)
  })

  it('propose de réessayer quand le serveur ne répond pas', async () => {
    failing['GET /api/public/artists'] = 500
    open('/artistes')
    const retry = await screen.findByText('Réessayer')
    failing = {}
    fireEvent.click(retry)
    await screen.findByText('Bruno')
  })

  it('envoie le formulaire de contact une fois valide', async () => {
    open('/contact')
    fireEvent.click(screen.getByText('Envoyer'))
    await screen.findByText('Email invalide')
    const sent = () => calls.filter((c) => c.method === 'POST')
    expect(sent()).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Zoé' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zoe@example.com' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Bonjour la galerie' } })
    fireEvent.click(screen.getByText('Envoyer'))
    await screen.findByText('Message envoyé')
    expect(sent()).toHaveLength(1)
    expect(sent()[0]).toMatchObject({ path: '/api/public/contact', body: { name: 'Zoé' } })
  })

  it("inscrit à la liste d'attente", async () => {
    responses['/api/public/lab/catalog'] = { ...catalog, open: false }
    open('/labomaton')
    fireEvent.change(await screen.findByLabelText('Votre email'), { target: { value: 'zoe@example.com' } })
    fireEvent.click(screen.getByText("S'inscrire"))
    await screen.findByText(/nous vous préviendrons/)
  })

  it('le studio renvoie à la présentation tant que Labomaton est fermé', async () => {
    responses['/api/public/lab/catalog'] = { ...catalog, open: false }
    open('/labomaton/creer')
    await screen.findByText('Bientôt disponible')
  })

  it('envoie une commande avec livraison, puis vide le panier', async () => {
    localStorage.setItem('labomaton-panier', JSON.stringify([cartItem]))
    open('/labomaton/panier')
    fireEvent.click(await screen.findByLabelText(/Livraison en France/))
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Zoé' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zoe@example.com' } })
    fireEvent.click(screen.getByText('Envoyer ma demande'))
    await screen.findByText('Indiquez votre adresse')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    fireEvent.change(screen.getByLabelText('Adresse'), { target: { value: '1 rue du Test' } })
    fireEvent.change(screen.getByLabelText('Code postal'), { target: { value: '90000' } })
    fireEvent.change(screen.getByLabelText('Ville'), { target: { value: 'Belfort' } })
    fireEvent.click(screen.getByText('Envoyer ma demande'))
    await screen.findByText(/votre demande est envoyée/)
    // 2 tirages à 15 € et 12 € de livraison.
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ total_cents: 4200, city: 'Belfort', items: [{ rotation: 90 }] })
    expect(JSON.parse(localStorage.getItem('labomaton-panier')!)).toEqual([])
  })

  it('garde le panier quand un produit a disparu ou que les prix ont changé', async () => {
    localStorage.setItem('labomaton-panier', JSON.stringify([cartItem]))
    failing['POST /api/public/lab/orders'] = 409
    open('/labomaton/panier')
    fireEvent.change(await screen.findByLabelText('Nom'), { target: { value: 'Zoé' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zoe@example.com' } })
    fireEvent.click(screen.getByText('Envoyer ma demande'))
    await screen.findByText(/viennent de changer/)
    expect(JSON.parse(localStorage.getItem('labomaton-panier')!)).toHaveLength(1)
    cleanup()

    localStorage.setItem('labomaton-panier', JSON.stringify([{ ...cartItem, paperId: 'disparu' }]))
    open('/labomaton/panier')
    await screen.findByText(/n'est plus proposé/)
    expect((screen.getByText('Envoyer ma demande') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('admin', () => {
  it('renvoie vers la connexion sans jeton', async () => {
    open('/admin/artistes')
    await screen.findByText('Se connecter')
  })

  it("affiche l'erreur de connexion en français", async () => {
    failing['POST /api/auth/login'] = 401
    open('/admin/login')
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'mauvais' } })
    fireEvent.click(screen.getByText('Se connecter'))
    await screen.findByText('Email ou mot de passe incorrect.')
  })

  it.each([
    ['/admin', 'Message de Zoé'],
    ['/admin', 'Commande de Zoé'],
    ['/admin/artistes', 'Bruno'],
    ['/admin/oeuvres', 'Fébrile'],
    ['/admin/editions', 'Tirage'],
    ['/admin/evenements', 'Expo test'],
    ['/admin/actualites', 'Article test'],
    ['/admin/medias', 'Tous les artistes (1)'],
    ['/admin/pages', 'La Galerie'],
    ['/admin/pages/galerie', 'Voir sur le site'],
    ['/admin/artistes/a2', 'Biographie'],
    ['/admin/oeuvres/plusieurs', 'Ajouter plusieurs œuvres'],
    ['/admin/oeuvres/inconnue', "Cet élément n'existe plus."],
    ['/admin/messages/c1', 'Répondre'],
    ['/admin/commandes/o1', 'Confirmer la commande'],
    ['/admin/messages', 'Zoé'],
    ['/admin/commandes', 'À confirmer'],
    ['/admin/labomaton', 'Ouvert au public'],
    ['/admin/waitlist', 'liste@example.com'],
    ['/admin/reglages', 'Mot de passe'],
  ])('%s affiche « %s »', async (path, text) => {
    open(path, true)
    await screen.findByText(text)
  })

  it('modifie les horaires et les coordonnées', async () => {
    open('/admin/reglages', true)
    fireEvent.change(await screen.findByLabelText('Heures'), { target: { value: '8h – 12h' } })
    fireEvent.click(screen.getByText('Enregistrer'))
    await screen.findByText('Enregistré')
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/api/admin/gallery', body: { ...gallery, hours: '8h – 12h' } })
  })

  it('change le mot de passe', async () => {
    open('/admin/reglages', true)
    const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
    await screen.findByLabelText('Heures')
    fill('Mot de passe actuel', 'ancien')
    fill('Nouveau mot de passe', 'nouveau-secret')
    fill('Nouveau mot de passe, encore une fois', 'autre-secret')
    const send = () => fireEvent.click(screen.getByText('Changer le mot de passe'))
    send()
    await screen.findByText('Les deux nouveaux mots de passe sont différents.')
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)

    fill('Nouveau mot de passe, encore une fois', 'nouveau-secret')
    failing['PUT /api/auth/password'] = 403
    send()
    await screen.findByText('Le mot de passe actuel est incorrect.')
    delete failing['PUT /api/auth/password']
    send()
    await screen.findByText('Mot de passe changé')
    expect(calls.filter((c) => c.method === 'PUT').at(-1)).toMatchObject({ path: '/api/auth/password', body: { current: 'ancien', new: 'nouveau-secret' } })
  })

  it('modifie le catalogue Labomaton', async () => {
    open('/admin/labomaton', true)
    fireEvent.change((await screen.findAllByLabelText('Nom du papier'))[0], { target: { value: 'Mon papier' } })
    fireEvent.change(screen.getAllByLabelText(/Fixe par tirage/)[0], { target: { value: '9.5' } })
    fireEvent.click(screen.getByText('Enregistrer'))
    await screen.findByText('Enregistré')
    const body = calls.find((c) => c.method === 'PUT')?.body as unknown as typeof catalog
    expect(body.papers[0].name).toBe('Mon papier')
    expect(body.settings.print_fee_cents).toBe(950)
  })

  it.each([
    ['/admin/artistes', '/api/admin/artists/a1', 'Alice'],
    ['/admin/oeuvres', '/api/admin/artworks/w1', 'Fébrile'],
    ['/admin/editions', '/api/admin/editions/e1', 'Tirage'],
    ['/admin/evenements', '/api/admin/events/v1', 'Expo test'],
    ['/admin/actualites', '/api/admin/posts/p1', 'Article test'],
  ])('%s : publier, modifier, supprimer', async (path, api, name) => {
    open(path, true)
    fireEvent.click(await screen.findByRole('switch', { name: `${name} en ligne` }))
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: 'POST', path: `${api}/publish` })))

    fireEvent.click(screen.getByText(name))
    fireEvent.click(await screen.findByText('Enregistrer'))
    await screen.findByText('Enregistré')
    expect(calls).toContainEqual(expect.objectContaining({ method: 'PUT', path: api }))

    fireEvent.click(await screen.findByText(name))
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer' }))
    const question = await screen.findByRole('alertdialog')
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    fireEvent.click(within(question).getByText('Supprimer'))
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: 'DELETE', path: api })))
    await waitFor(() => expect(screen.queryByText(name)).toBeNull())
  })

  it("n'enregistre jamais les données d'un élément sur un autre", async () => {
    open('/admin/artistes', true)
    fireEvent.click(await screen.findByText('Alice'))
    await screen.findByDisplayValue('Alice')
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Artistes' }))
    fireEvent.click(await screen.findByText('Bruno'))
    await screen.findByDisplayValue('Bruno')
    fireEvent.click(screen.getByText('Enregistrer'))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/api/admin/artists/a2', body: { name: 'Bruno' } }))
  })

  it('un champ vidé est bien effacé', async () => {
    open('/admin/oeuvres/w1', true)
    fireEvent.change(await screen.findByLabelText('Technique'), { target: { value: '' } })
    fireEvent.click(screen.getByText('Enregistrer'))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ medium: null, year: 2025, media_ids: ['m1'] }))
  })

  it('prévient avant de perdre une saisie', async () => {
    open('/admin/artistes/a1', true)
    fireEvent.change(await screen.findByLabelText('Nom'), { target: { value: 'Alicia' } })
    const leave = () => fireEvent.click(within(screen.getByRole('main')).getByText('Artistes'))
    leave()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Annuler'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    screen.getByDisplayValue('Alicia')
    leave()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Quitter sans enregistrer'))
    await screen.findByText('Bruno')
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
  })

  it("signale une œuvre invisible parce que l'artiste est en brouillon", async () => {
    responses['/api/admin/artists'] = [{ ...alice, published: false }, bruno]
    try {
      open('/admin', true)
      fireEvent.click(await screen.findByText('1 œuvre incomplète ou invisible'))
      await screen.findByText("Invisible : l'artiste est en brouillon")
    } finally {
      responses['/api/admin/artists'] = [alice, bruno]
    }
  })

  it("dit où une image est utilisée avant de la supprimer", async () => {
    open('/admin/medias', true)
    fireEvent.click(await screen.findByRole('button', { name: 'Image test' }))
    await screen.findByText('Portrait de Alice')
    fireEvent.click(screen.getByText('Supprimer'))
    const question = await screen.findByRole('alertdialog')
    expect(question.textContent).toContain('Œuvre « Fébrile »')
    fireEvent.click(within(question).getByText('Annuler'))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
  })

  it('ouvrir un message le marque comme lu, puis on peut l\'archiver', async () => {
    open('/admin/messages', true)
    fireEvent.click(await screen.findByText('Zoé'))
    const status = (value: string) => expect.objectContaining({ method: 'PUT', path: '/api/admin/messages/c1/status', body: { status: value } })
    await waitFor(() => expect(calls).toContainEqual(status('read')))
    fireEvent.click(screen.getByText('Archiver'))
    await waitFor(() => expect(calls).toContainEqual(status('archived')))
  })

  it("fait avancer une commande d'une étape", async () => {
    open('/admin/commandes/o1', true)
    fireEvent.click(await screen.findByText('Confirmer la commande'))
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: 'PUT', path: '/api/admin/lab/orders/o1/status', body: { status: 'confirmed' } })))
  })

  it("montre l'erreur et garde le formulaire quand l'enregistrement échoue", async () => {
    failing['PUT /api/admin/artists/a1'] = 409
    open('/admin/artistes/a1', true)
    fireEvent.click(await screen.findByText('Enregistrer'))
    expect((await screen.findByRole('alert')).textContent).toBe('Ce nom est déjà utilisé.')
    screen.getByDisplayValue('Alice')
  })

  it("exporte la liste d'attente avec le jeton dans l'en-tête", async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    open('/admin/waitlist', true)
    fireEvent.click(await screen.findByText('Exporter'))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
    expect(calls).toContainEqual(expect.objectContaining({ path: '/api/admin/waitlist/export', auth: 'Bearer jeton' }))
  })
})
