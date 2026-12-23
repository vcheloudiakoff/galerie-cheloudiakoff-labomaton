import { adminApi } from '@/api/client'
import { Collection } from '@/components/admin/Collection'
import { ImageField } from '@/components/admin/ImageField'
import { MarkdownEditor } from '@/components/admin/MarkdownEditor'
import { Field } from '@/components/admin/ui'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/lib/utils'
import type { PostWithHero } from '@/types'

const api = {
  list: () => adminApi.listPosts(),
  create: adminApi.createPost,
  update: adminApi.updatePost,
  remove: adminApi.deletePost,
  toggle: adminApi.togglePostPublish,
}

export function AdminPosts() {
  return (
    <Collection
      title="Actualités" path="/admin/actualites" api={api}
      words={{ create: 'Nouvelle actualité', remove: 'Supprimer cette actualité', empty: 'Aucune actualité pour le moment.' }}
      name={(p) => p.title}
      detail={(p) => formatDate(p.published_at || p.created_at)}
      image={(p) => p.hero}
      href={(p) => `/actualites/${p.slug}`}
      toValues={(p: PostWithHero | null) => ({
        title: p?.title ?? '',
        body: p?.body_md ?? '',
        hero: p?.hero ? [p.hero] : [],
        published: p?.published ?? false,
      })}
      toPayload={(v) => ({ title: v.title.trim(), body_md: v.body || null, hero_media_id: v.hero[0]?.id ?? null, published: v.published })}
      main={(v, set) => (
        <>
          <Field label="Titre"><Input required value={v.title} onChange={(e) => set({ title: e.target.value })} /></Field>
          <MarkdownEditor label="Texte" rows={14} value={v.body} onChange={(body) => set({ body })} />
        </>
      )}
      side={(v, set) => <ImageField label="Image" value={v.hero} onChange={(hero) => set({ hero })} />}
    />
  )
}
