import { Link } from 'react-router-dom'
import { Tile } from '@/components/public/ui'
import type { EditionWithMedia } from '@/types'

export function EditionTile({ edition, showArtist = false }: { edition: EditionWithMedia; showArtist?: boolean }) {
  return (
    <Tile
      image={edition.media[0]}
      title={edition.title}
      lines={[
        [edition.medium, edition.year].filter(Boolean).join(', '),
        edition.dimensions,
        edition.edition_size,
        edition.price_note,
      ]}
      whole
    >
      {showArtist && (
        <Link to={`/artistes/${edition.artist_slug}`} className="block mt-1 text-sm underline underline-offset-4 hover:no-underline">
          {edition.artist_name}
        </Link>
      )}
      {edition.artsper_url && (
        <a
          href={edition.artsper_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block mt-2 text-sm underline underline-offset-4 hover:no-underline"
        >
          Voir sur Artsper
        </a>
      )}
    </Tile>
  )
}
