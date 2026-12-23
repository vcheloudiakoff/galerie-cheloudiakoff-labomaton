import { Link } from 'react-router-dom'
import { adminApi } from '@/api/client'
import { Collection } from '@/components/admin/Collection'
import { ImageField } from '@/components/admin/ImageField'
import { MarkdownEditor } from '@/components/admin/MarkdownEditor'
import { Field } from '@/components/admin/ui'
import { Input } from '@/components/ui/input'
import { sorted, useList } from '@/hooks/useList'
import { artistWarning } from '@/lib/adminChecks'
import type { ArtistWithPortrait } from '@/types'

const api = {
  list: sorted(() => adminApi.listArtists()),
  create: adminApi.createArtist,
  update: adminApi.updateArtist,
  remove: adminApi.deleteArtist,
  toggle: adminApi.toggleArtistPublish,
}
const loadWorks = async () => (await Promise.all([adminApi.listArtworks(), adminApi.listEditions()])).flat()

export function AdminArtists() {
  const works = useList(loadWorks)
  const count = (id: string) => works?.filter((w) => w.artist_id === id).length ?? 0

  return (
    <Collection
      title="Artistes" path="/admin/artistes" api={api}
      words={{ create: 'Nouvel artiste', remove: 'Supprimer cet artiste', empty: 'Aucun artiste pour le moment.' }}
      removeText="Toutes ses œuvres et éditions seront supprimées aussi. Pour le masquer sans rien perdre, mettez-le plutôt en brouillon."
      name={(a) => a.name}
      detail={(a) => (!works ? '' : !count(a.id) ? 'Aucune œuvre' : count(a.id) === 1 ? '1 œuvre' : `${count(a.id)} œuvres`)}
      image={(a) => a.portrait ?? works?.find((w) => w.artist_id === a.id && w.media?.length)?.media[0]}
      href={(a) => `/artistes/${a.slug}`}
      warning={(a) => works && artistWarning(a, works)}
      toValues={(a: ArtistWithPortrait | null) => ({
        id: a?.id,
        name: a?.name ?? '',
        bio: a?.bio_md ?? '',
        portrait: a?.portrait ? [a.portrait] : [],
        artsper: a?.artsper_url ?? '',
        website: a?.website_url ?? '',
        instagram: a?.instagram_url ?? '',
        published: a?.published ?? false,
      })}
      toPayload={(v) => ({
        name: v.name.trim(),
        bio_md: v.bio || null,
        portrait_media_id: v.portrait[0]?.id ?? null,
        artsper_url: v.artsper || null,
        website_url: v.website || null,
        instagram_url: v.instagram || null,
        published: v.published,
      })}
      main={(v, set) => (
        <>
          <Field label="Nom"><Input required value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <MarkdownEditor label="Biographie" value={v.bio} onChange={(bio) => set({ bio })} />
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Artsper"><Input type="url" placeholder="https://" value={v.artsper} onChange={(e) => set({ artsper: e.target.value })} /></Field>
            <Field label="Site web"><Input type="url" placeholder="https://" value={v.website} onChange={(e) => set({ website: e.target.value })} /></Field>
            <Field label="Instagram"><Input type="url" placeholder="https://" value={v.instagram} onChange={(e) => set({ instagram: e.target.value })} /></Field>
          </div>
        </>
      )}
      side={(v, set) => (
        <>
          <ImageField label="Portrait" value={v.portrait} artistId={v.id} onChange={(portrait) => set({ portrait })} />
          {v.id && (
            <p className="flex flex-col gap-2 text-sm">
              <Link className="underline underline-offset-4" to={`/admin/oeuvres?artiste=${v.id}`}>Ses œuvres</Link>
              <Link className="underline underline-offset-4" to={`/admin/editions?artiste=${v.id}`}>Ses éditions</Link>
            </p>
          )}
        </>
      )}
    />
  )
}
