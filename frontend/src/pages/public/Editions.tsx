import { publicApi } from '@/api/client'
import { EditionTile } from '@/components/public/EditionTile'
import { Empty, LoadError, Loading, Page, Seo, gridWide } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'

export function Editions() {
  const { data: editions, loading, retry } = useLoad(() => publicApi.getEditions())
  if (loading) return <Loading />
  if (!editions) return <LoadError onRetry={retry} />

  return (
    <Page title="Éditions">
      <Seo title="Éditions" description="Tirages limités, numérotés et signés par les artistes de la galerie." />
      {editions.length === 0 ? (
        <Empty>Aucune édition pour le moment.</Empty>
      ) : (
        <div className={gridWide}>
          {editions.map((edition) => <EditionTile key={edition.id} edition={edition} showArtist />)}
        </div>
      )}
    </Page>
  )
}
