import ReactMarkdown from 'react-markdown'
import { publicApi } from '@/api/client'
import { LoadError, Loading, Page, Seo } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'

export function Gallery() {
  const { data: page, loading, retry } = useLoad(() => publicApi.getPage('galerie'))
  if (loading) return <Loading />
  if (!page) return <LoadError onRetry={retry} />

  return (
    <Page title={page.title}>
      <Seo title={page.title} description="La Galerie Cheloudiakoff, lieu dédié à l'art contemporain à Belfort." />
      {page.hero && (
        <img src={page.hero.url} alt={page.hero.alt || page.title} className="w-full max-h-[60vh] object-cover mb-10" />
      )}
      {page.body_md && (
        <div className="prose text-lg !max-w-2xl">
          <ReactMarkdown>{page.body_md}</ReactMarkdown>
        </div>
      )}
    </Page>
  )
}
