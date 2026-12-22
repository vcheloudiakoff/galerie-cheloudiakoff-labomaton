import { publicApi } from '@/api/client'
import { Empty, LoadError, Loading, Page, Seo, Tile, gridWide } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'
import { formatDate } from '@/lib/utils'

export function News() {
  const { data: posts, loading, retry } = useLoad(() => publicApi.getPosts())
  if (loading) return <Loading />
  if (!posts) return <LoadError onRetry={retry} />

  return (
    <Page title="Actualités">
      <Seo title="Actualités" description="Les dernières actualités de la Galerie Cheloudiakoff." />
      {posts.length === 0 ? (
        <Empty>Aucune actualité pour le moment.</Empty>
      ) : (
        <div className={gridWide}>
          {posts.map((post) => (
            <Tile
              key={post.id}
              to={`/actualites/${post.slug}`}
              image={post.hero}
              title={post.title}
              lines={[formatDate(post.published_at || post.created_at)]}
              wide
            />
          ))}
        </div>
      )}
    </Page>
  )
}
