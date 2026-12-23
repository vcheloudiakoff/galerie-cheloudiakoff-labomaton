import { adminApi } from '@/api/client'
import { Collection } from '@/components/admin/Collection'
import { Field } from '@/components/admin/ui'
import { WorkMain, WorkSide, workPayload, workTabs, workValues } from '@/components/admin/WorkFields'
import { Input } from '@/components/ui/input'
import { sorted, useList } from '@/hooks/useList'
import { workWarning } from '@/lib/adminChecks'
import type { EditionWithMedia } from '@/types'

const api = {
  list: () => adminApi.listEditions(),
  create: adminApi.createEdition,
  update: adminApi.updateEdition,
  remove: adminApi.deleteEdition,
  toggle: adminApi.toggleEditionPublish,
}
const loadArtists = sorted(() => adminApi.listArtists())

export function AdminEditions() {
  const artists = useList(loadArtists) ?? []
  return (
    <Collection
      title="Éditions" path="/admin/editions" tabs={workTabs} api={api}
      words={{ create: 'Nouvelle édition', remove: 'Supprimer cette édition', empty: 'Aucune édition pour le moment.' }}
      removeText="Cette action est définitive. Ses images restent dans la bibliothèque."
      name={(e) => e.title}
      detail={(e) => [e.artist_name, e.year, e.edition_size].filter(Boolean).join(', ')}
      image={(e) => e.media?.[0]}
      href={(e) => `/artistes/${e.artist_slug}`}
      warning={(e) => workWarning(e, artists)}
      artists={artists} artistOf={(e) => e.artist_id}
      toValues={(e: EditionWithMedia | null, params) => ({ ...workValues(e, params), size: e?.edition_size ?? '' })}
      toPayload={(v) => ({ ...workPayload(v), edition_size: v.size || null })}
      main={(v, set) => (
        <>
          <WorkMain v={v} set={set} artists={artists} mediumExample="Lithographie" />
          <Field label="Tirage"><Input placeholder="30 ex. numérotés et signés" value={v.size} onChange={(e) => set({ size: e.target.value })} /></Field>
        </>
      )}
      side={(v, set) => <WorkSide v={v} set={set} />}
    />
  )
}
