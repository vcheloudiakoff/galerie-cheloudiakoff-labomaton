import { publicApi } from '@/api/client'
import { Empty, LoadError, Loading, Page, Seo, Tile, grid } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'

export function Artists() {
  const { data: artists, loading, retry } = useLoad(() => publicApi.getArtists())
  if (loading) return <Loading />
  if (!artists) return <LoadError onRetry={retry} />

  return (
    <Page title="Artistes">
      <Seo title="Artistes" description="Les artistes représentés par la Galerie Cheloudiakoff à Belfort." />
      {artists.length === 0 ? (
        <Empty>Aucun artiste pour le moment.</Empty>
      ) : (
        <div className={grid}>
          {artists.map((artist) => (
            <Tile key={artist.id} to={`/artistes/${artist.slug}`} image={artist.portrait} title={artist.name} />
          ))}
        </div>
      )}
    </Page>
  )
}
