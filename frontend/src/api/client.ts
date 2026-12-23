import type {
  HomeData,
  ArtistWithPortrait,
  ArtistDetailResponse,
  EventWithDetails,
  PostWithHero,
  PageWithHero,
  Media,
  ContactMessage,
  WaitlistEntry,
  LoginResponse,
  ArtworkWithMedia,
  EditionWithMedia,
} from '@/types'
import type { GallerySettings } from '@/lib/gallery'
import type { Crop, LabCatalog, LabOrder, LabPhoto, LabStatus, PublicLabOrder } from '@/lib/lab'

const API_BASE = '/api'

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

function errorMessage(status: number, endpoint: string): string {
  if (endpoint === '/auth/login' && status === 401) return 'Email ou mot de passe incorrect.'
  if (endpoint === '/auth/password' && status === 403) return 'Le mot de passe actuel est incorrect.'
  switch (status) {
    case 401: return 'Session expirée, reconnectez-vous.'
    case 404: return 'Élément introuvable.'
    case 409: return 'Ce nom est déjà utilisé.'
    case 413: return `Fichier trop lourd (${endpoint.startsWith('/public/lab') ? 60 : 25} Mo maximum).`
    case 400:
    case 422: return 'Certaines informations sont invalides, vérifiez le formulaire.'
    default: return 'Une erreur est survenue, réessayez.'
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('token')

  const headers: Record<string, string> = {}

  if (options.headers) {
    const existingHeaders = options.headers as Record<string, string>
    Object.assign(headers, existingHeaders)
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    // Session expirée : on renvoie vers la connexion plutôt que d'échouer en silence.
    if (response.status === 401 && token && endpoint.startsWith('/admin')) {
      localStorage.removeItem('token')
      window.location.assign('/admin/login')
    }
    throw new ApiError(response.status, errorMessage(response.status, endpoint))
  }

  if (response.status === 204) {
    return {} as T
  }

  return response.json()
}

async function requestBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
  })
  if (!response.ok) throw new ApiError(response.status, errorMessage(response.status, endpoint))
  return response.blob()
}

export type LabOrderRequest = {
  name: string
  email: string
  phone: string | null
  delivery: 'pickup' | 'shipping'
  address: string | null
  postal_code: string | null
  city: string | null
  note: string | null
  total_cents: number
  items: {
    photo_id: string
    format_id: string
    landscape: boolean
    paper_id: string
    frame_id: string | null
    mat: boolean
    rotation: number
    crop: Crop
    quantity: number
  }[]
}

// Auth
export const auth = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ id: string; email: string; role: string }>('/auth/me'),

  changePassword: (current: string, next: string) =>
    request<{ success: boolean }>('/auth/password', { method: 'PUT', body: JSON.stringify({ current, new: next }) }),
}

// Public API
export const publicApi = {
  getHome: () => request<HomeData>('/public/home'),

  getGallery: () => request<GallerySettings>('/public/gallery'),

  getArtists: (page = 1, perPage = 500) =>
    request<ArtistWithPortrait[]>(`/public/artists?page=${page}&per_page=${perPage}`),

  getArtist: (slug: string) =>
    request<ArtistDetailResponse>(`/public/artists/${slug}`),

  getEditions: (page = 1, perPage = 500) =>
    request<EditionWithMedia[]>(`/public/editions?page=${page}&per_page=${perPage}`),

  getEvents: (page = 1, perPage = 500) =>
    request<EventWithDetails[]>(`/public/events?page=${page}&per_page=${perPage}`),

  getEvent: (slug: string) =>
    request<EventWithDetails>(`/public/events/${slug}`),

  getPosts: (page = 1, perPage = 500) =>
    request<PostWithHero[]>(`/public/posts?page=${page}&per_page=${perPage}`),

  getPost: (slug: string) =>
    request<PostWithHero>(`/public/posts/${slug}`),

  getPage: (key: string) =>
    request<PageWithHero>(`/public/pages/${key}`),

  sendContact: (data: { name: string; email: string; message: string }) =>
    request<ContactMessage>('/public/contact', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  joinWaitlist: (email: string, source?: string) =>
    request<{ success: boolean; message: string }>('/public/waitlist', {
      method: 'POST',
      body: JSON.stringify({ email, source }),
    }),

  getLabCatalog: () => request<LabCatalog>('/public/lab/catalog'),

  uploadLabPhoto: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<LabPhoto>('/public/lab/photos', { method: 'POST', body })
  },

  createLabOrder: (order: LabOrderRequest) =>
    request<PublicLabOrder>('/public/lab/orders', { method: 'POST', body: JSON.stringify(order) }),

  getLabOrder: (token: string) => request<PublicLabOrder>(`/public/lab/orders/${token}`),
}

// Admin API
export const adminApi = {
  // Media
  listMedia: (page = 1, perPage = 500, folder?: string, artistId?: string) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (folder) params.set('folder', folder)
    if (artistId) params.set('artist_id', artistId)
    return request<Media[]>(`/admin/media?${params}`)
  },

  listMediaFolders: () =>
    request<string[]>('/admin/media/folders'),

  uploadMedia: (file: File, alt?: string, credit?: string, folder?: string, artistId?: string) => {
    const formData = new FormData()
    formData.append('file', file)
    if (alt) formData.append('alt', alt)
    if (credit) formData.append('credit', credit)
    if (folder) formData.append('folder', folder)
    if (artistId) formData.append('artist_id', artistId)
    return request<Media>('/admin/media', {
      method: 'POST',
      body: formData,
    })
  },

  updateMedia: (id: string, data: { alt?: string; credit?: string; folder?: string; artist_id?: string }) =>
    request<Media>(`/admin/media/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteMedia: (id: string) =>
    request<{ success: boolean }>(`/admin/media/${id}`, { method: 'DELETE' }),

  // Artists
  listArtists: (search?: string, page = 1, perPage = 500) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (search) params.set('q', search)
    return request<ArtistWithPortrait[]>(`/admin/artists?${params}`)
  },

  getArtist: (id: string) =>
    request<ArtistWithPortrait>(`/admin/artists/${id}`),

  createArtist: (data: Partial<ArtistWithPortrait>) =>
    request<ArtistWithPortrait>('/admin/artists', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateArtist: (id: string, data: Partial<ArtistWithPortrait>) =>
    request<ArtistWithPortrait>(`/admin/artists/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteArtist: (id: string) =>
    request<{ success: boolean }>(`/admin/artists/${id}`, { method: 'DELETE' }),

  toggleArtistPublish: (id: string) =>
    request<ArtistWithPortrait>(`/admin/artists/${id}/publish`, { method: 'POST' }),

  // Artworks
  listArtworks: (search?: string, page = 1, perPage = 500) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (search) params.set('q', search)
    return request<ArtworkWithMedia[]>(`/admin/artworks?${params}`)
  },

  getArtwork: (id: string) =>
    request<ArtworkWithMedia>(`/admin/artworks/${id}`),

  createArtwork: (data: Partial<ArtworkWithMedia> & { media_ids?: string[] }) =>
    request<ArtworkWithMedia>('/admin/artworks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateArtwork: (id: string, data: Partial<ArtworkWithMedia> & { media_ids?: string[] }) =>
    request<ArtworkWithMedia>(`/admin/artworks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteArtwork: (id: string) =>
    request<{ success: boolean }>(`/admin/artworks/${id}`, { method: 'DELETE' }),

  toggleArtworkPublish: (id: string) =>
    request<ArtworkWithMedia>(`/admin/artworks/${id}/publish`, { method: 'POST' }),

  // Editions
  listEditions: (search?: string, page = 1, perPage = 500) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (search) params.set('q', search)
    return request<EditionWithMedia[]>(`/admin/editions?${params}`)
  },

  getEdition: (id: string) =>
    request<EditionWithMedia>(`/admin/editions/${id}`),

  createEdition: (data: Partial<EditionWithMedia> & { media_ids?: string[] }) =>
    request<EditionWithMedia>('/admin/editions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateEdition: (id: string, data: Partial<EditionWithMedia> & { media_ids?: string[] }) =>
    request<EditionWithMedia>(`/admin/editions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteEdition: (id: string) =>
    request<{ success: boolean }>(`/admin/editions/${id}`, { method: 'DELETE' }),

  toggleEditionPublish: (id: string) =>
    request<EditionWithMedia>(`/admin/editions/${id}/publish`, { method: 'POST' }),

  // Events
  listEvents: (search?: string, page = 1, perPage = 500) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (search) params.set('q', search)
    return request<EventWithDetails[]>(`/admin/events?${params}`)
  },

  getEvent: (id: string) =>
    request<EventWithDetails>(`/admin/events/${id}`),

  createEvent: (data: Partial<EventWithDetails> & { artist_ids?: string[] }) =>
    request<EventWithDetails>('/admin/events', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateEvent: (id: string, data: Partial<EventWithDetails> & { artist_ids?: string[] }) =>
    request<EventWithDetails>(`/admin/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteEvent: (id: string) =>
    request<{ success: boolean }>(`/admin/events/${id}`, { method: 'DELETE' }),

  toggleEventPublish: (id: string) =>
    request<EventWithDetails>(`/admin/events/${id}/publish`, { method: 'POST' }),

  // Posts
  listPosts: (search?: string, page = 1, perPage = 500) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
    if (search) params.set('q', search)
    return request<PostWithHero[]>(`/admin/posts?${params}`)
  },

  getPost: (id: string) =>
    request<PostWithHero>(`/admin/posts/${id}`),

  createPost: (data: Partial<PostWithHero>) =>
    request<PostWithHero>('/admin/posts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updatePost: (id: string, data: Partial<PostWithHero>) =>
    request<PostWithHero>(`/admin/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deletePost: (id: string) =>
    request<{ success: boolean }>(`/admin/posts/${id}`, { method: 'DELETE' }),

  togglePostPublish: (id: string) =>
    request<PostWithHero>(`/admin/posts/${id}/publish`, { method: 'POST' }),

  // Pages
  listPages: () =>
    request<PageWithHero[]>('/admin/pages'),

  getPage: (key: string) =>
    request<PageWithHero>(`/admin/pages/${key}`),

  updatePage: (key: string, data: Partial<PageWithHero>) =>
    request<PageWithHero>(`/admin/pages/${key}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateGallery: (settings: GallerySettings) =>
    request<GallerySettings>('/admin/gallery', { method: 'PUT', body: JSON.stringify(settings) }),

  // Messages
  listMessages: (page = 1, perPage = 500) =>
    request<ContactMessage[]>(`/admin/messages?page=${page}&per_page=${perPage}`),

  updateMessageStatus: (id: string, status: string) =>
    request<ContactMessage>(`/admin/messages/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  // Waitlist
  listWaitlist: (page = 1, perPage = 500) =>
    request<WaitlistEntry[]>(`/admin/waitlist?page=${page}&per_page=${perPage}`),

  exportWaitlist: () => requestBlob('/admin/waitlist/export'),

  // Labomaton
  updateLabCatalog: (catalog: LabCatalog) =>
    request<LabCatalog>('/admin/lab/catalog', { method: 'PUT', body: JSON.stringify(catalog) }),

  listLabOrders: (page = 1, perPage = 500) =>
    request<LabOrder[]>(`/admin/lab/orders?page=${page}&per_page=${perPage}`),

  updateLabOrderStatus: (id: string, status: LabStatus) =>
    request<LabOrder>(`/admin/lab/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),

  getLabPhoto: (id: string) => requestBlob(`/admin/lab/photos/${id}`),
}
