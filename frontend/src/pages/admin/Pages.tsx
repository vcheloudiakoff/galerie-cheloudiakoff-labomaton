import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Editor } from '@/components/admin/Editor'
import { ImageField } from '@/components/admin/ImageField'
import { MarkdownEditor } from '@/components/admin/MarkdownEditor'
import { Failed, Field, Nothing, PageHead, Waiting } from '@/components/admin/ui'
import { Input } from '@/components/ui/input'
import { useLoad } from '@/hooks/useLoad'

/** Ce que le site affiche de chaque page. Les autres pages n'ont rien à modifier ici. */
const known: Record<string, { name: string; about: string; href: string; text: string; image: string; title: boolean }> = {
  accueil: {
    name: 'Accueil', about: 'La phrase sous le logo et la grande image', href: '/',
    text: 'Phrase sous le logo', image: "Image d'accueil", title: false,
  },
  galerie: { name: 'La Galerie', about: 'Le texte de présentation et son image', href: '/galerie', text: 'Texte', image: 'Image', title: true },
}

export function AdminPages() {
  const { key } = useParams()
  const [version, setVersion] = useState(0)
  const { data, loading, retry } = useLoad(() => adminApi.listPages(), String(version))
  const head = <PageHead title="Pages" />

  if (loading) return <>{!key && head}<Waiting /></>
  if (!data) return <>{head}<Failed onRetry={retry} /></>
  const pages = data.filter((p) => p.key in known)

  if (key) {
    const page = pages.find((p) => p.key === key)
    if (!page) return <>{head}<Nothing>Cette page n'existe pas.</Nothing></>
    const info = known[key]
    return (
      <Editor
        key={key} title={info.name} back="/admin/pages" backLabel="Pages" href={info.href}
        initial={{ title: page.title, body: page.body_md ?? '', hero: page.hero ? [page.hero] : [] }}
        onSave={(v) => adminApi.updatePage(key, { title: v.title, body_md: v.body || null, hero_media_id: v.hero[0]?.id ?? null }).then(() => setVersion(version + 1))}
        main={(v, set) => (
          <>
            {info.title && <Field label="Titre"><Input required value={v.title} onChange={(e) => set({ title: e.target.value })} /></Field>}
            <MarkdownEditor label={info.text} rows={info.title ? 14 : 3} value={v.body} onChange={(body) => set({ body })} />
          </>
        )}
        side={(v, set) => <ImageField label={info.image} value={v.hero} onChange={(hero) => set({ hero })} />}
      />
    )
  }

  return (
    <>
      {head}
      <ul className="divide-y border-y">
        {pages.map((page) => (
          <li key={page.key}>
            <Link to={`/admin/pages/${page.key}`} className="flex items-center gap-4 px-2 py-3 hover:bg-muted/50">
              <span className="h-14 w-14 shrink-0 overflow-hidden rounded bg-muted">
                {page.hero && <img src={page.hero.url} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{known[page.key].name}</span>
                <span className="block text-sm text-muted-foreground">{known[page.key].about}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
