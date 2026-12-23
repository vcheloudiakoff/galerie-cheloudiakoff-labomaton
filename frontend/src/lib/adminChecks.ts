/** Ce qui empêche un contenu en ligne d'être bien visible sur le site. */
import type { Media } from '@/types'

type Published = { id: string; published: boolean }
type Work = { artist_id: string; published: boolean; media: Media[] }

export function workWarning(work: Work, artists: Published[]): string | undefined {
  if (artists.length && !artists.some((a) => a.id === work.artist_id && a.published)) return "Invisible : l'artiste est en brouillon"
  if (!work.media?.length) return 'Sans image'
}

export function artistWarning(artist: Published, works: Work[]): string | undefined {
  if (!works.some((w) => w.published && w.artist_id === artist.id)) return 'Aucune œuvre en ligne'
}
