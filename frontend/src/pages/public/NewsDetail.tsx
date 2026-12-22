import { useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { ApiError, publicApi } from '@/api/client'
import { LoadError, Loading, NotFound, Page, Seo } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'
import { formatDate } from '@/lib/utils'

export function NewsDetail() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { data: post, error, loading, retry } = useLoad(() => publicApi.getPost(slug), slug)

  if (loading) return <Loading />
  if (error instanceof ApiError && error.status === 404) {
    return <NotFound title="Article introuvable" to="/actualites" label="Voir les actualités" />
  }
  if (!post) return <LoadError onRetry={retry} />

  return (
    <Page>
      <Seo title={post.title} description={post.body_md?.replace(/[#*_>]/g, '').slice(0, 160)} />
      <article className="max-w-2xl mx-auto">
        <p className="text-sm text-muted-foreground mb-2">{formatDate(post.published_at || post.created_at)}</p>
        <h1 className="font-serif text-3xl md:text-4xl mb-8">{post.title}</h1>
        {post.hero && <img src={post.hero.url} alt={post.hero.alt || ''} className="w-full mb-8" />}
        {post.body_md && (
          <div className="prose">
            <ReactMarkdown>{post.body_md}</ReactMarkdown>
          </div>
        )}
      </article>
    </Page>
  )
}
