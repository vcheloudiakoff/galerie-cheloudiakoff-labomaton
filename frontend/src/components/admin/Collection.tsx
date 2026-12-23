import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Plus, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { notifyError } from '@/components/ui/toaster'
import type { Media } from '@/types'
import { ask } from './Confirm'
import { Editor, type Fields } from './Editor'
import { Failed, Nothing, PageHead, plain, SearchInput, Segments, Select, Waiting, type Tab } from './ui'

type Item = { id: string; published: boolean }
type State = 'tous' | 'en-ligne' | 'brouillon' | 'a-verifier'

export type CollectionProps<T extends Item, V extends { published: boolean }, P> = {
  title: string
  path: string
  tabs?: Tab[]
  /** Textes accordés : « Nouvelle œuvre », « Supprimer cette œuvre ? ». */
  words: { create: string; remove: string; empty: string }
  removeText?: string
  api: {
    list: () => Promise<T[]>
    create: (data: P) => Promise<unknown>
    update: (id: string, data: P) => Promise<unknown>
    remove: (id: string) => Promise<unknown>
    toggle: (id: string) => Promise<{ published: boolean }>
  }
  name: (item: T) => string
  detail: (item: T) => string
  image?: (item: T) => Media | null | undefined
  href: (item: T) => string
  /** Ce qui empêche un élément en ligne d'être bien visible. */
  warning?: (item: T) => string | undefined
  /** Filtre par artiste. */
  artists?: { id: string; name: string }[]
  artistOf?: (item: T) => string
  actions?: ReactNode
  toValues: (item: T | null, params: URLSearchParams) => V
  toPayload: (values: V) => P
  main: Fields<V>
  side?: Fields<V>
}

/** Liste et formulaire d'un type de contenu. L'adresse retient l'élément ouvert et les filtres. */
export function Collection<T extends Item, V extends { published: boolean }, P>(props: CollectionProps<T, V, P>) {
  const { title, path, words, api, name } = props
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<T[]>()
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const scroll = useRef(0)

  const { list } = api
  const load = useCallback(() => {
    setFailed(false)
    return list().then(setItems).catch((error) => {
      notifyError(error)
      setFailed(true)
    })
  }, [list])
  useEffect(() => {
    load()
  }, [load])

  // On retrouve la liste là où on l'avait laissée.
  useEffect(() => {
    if (!id && scroll.current) window.scrollTo(0, scroll.current)
  }, [id])

  const search = params.toString() && `?${params}`
  const filter = (key: string, value: string) =>
    setParams((current) => {
      if (value) current.set(key, value)
      else current.delete(key)
      return current
    }, { replace: true })

  const head = (
    <PageHead title={title} tabs={props.tabs}>
      {props.actions}
      <Button asChild><Link to={`${path}/nouveau${search}`}><Plus />{words.create}</Link></Button>
    </PageHead>
  )
  if (!items) return <>{!id && head}{failed ? <Failed onRetry={load} /> : <Waiting />}</>

  if (id) {
    const item = id === 'nouveau' ? null : items.find((x) => x.id === id)
    if (item === undefined) return <>{head}<Nothing>Cet élément n'existe plus.</Nothing></>
    return (
      <Editor
        key={id} title={item ? name(item) : words.create} back={path + search} backLabel={title}
        initial={props.toValues(item, params)} href={item?.published ? props.href(item) : undefined}
        main={props.main} side={props.side}
        onSave={async (values) => {
          const data = props.toPayload(values)
          await (item ? api.update(item.id, data) : api.create(data))
          await load()
        }}
        onDelete={item ? async () => {
          if (!(await ask({ title: `${words.remove} ?`, text: `« ${name(item)} »\n${props.removeText ?? 'Cette action est définitive.'}`, action: 'Supprimer' }))) return false
          try {
            await api.remove(item.id)
            setItems(items.filter((x) => x.id !== item.id))
            return true
          } catch (error) {
            notifyError(error)
            return false
          }
        } : undefined}
      />
    )
  }

  const warn = (item: T) => (item.published ? props.warning?.(item) : undefined)
  const toCheck = items.filter(warn).length
  const wanted = (params.get('etat') as State) ?? 'tous'
  const state = wanted === 'a-verifier' && !toCheck ? 'tous' : wanted
  const artist = params.get('artiste') ?? ''
  const shown = items.filter(
    (item) =>
      (state === 'tous' || (state === 'a-verifier' ? !!warn(item) : item.published === (state === 'en-ligne'))) &&
      (!artist || !props.artistOf || props.artistOf(item) === artist) &&
      plain(`${name(item)} ${props.detail(item)}`).includes(plain(query.trim()))
  )

  const toggle = async (item: T) => {
    try {
      const { published } = await api.toggle(item.id)
      setItems((current) => current?.map((x) => (x.id === item.id ? { ...x, published } : x)))
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <>
      {head}
      <div className="flex flex-wrap gap-2 mb-4">
        <SearchInput value={query} onChange={setQuery} />
        {props.artists && (
          <Select aria-label="Filtrer par artiste" className="max-w-full" value={artist} onChange={(e) => filter('artiste', e.target.value)}>
            <option value="">Tous les artistes</option>
            {props.artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        )}
        <div className="max-w-full overflow-x-auto">
          <Segments<State>
            label="État" value={state} onChange={(value) => filter('etat', value === 'tous' ? '' : value)}
            options={[
              { value: 'tous', label: 'Tous' },
              { value: 'en-ligne', label: 'En ligne' },
              { value: 'brouillon', label: 'Brouillons' },
              ...(toCheck ? [{ value: 'a-verifier' as const, label: `À vérifier (${toCheck})` }] : []),
            ]}
          />
        </div>
      </div>

      {!shown.length ? <Nothing>{items.length ? 'Aucun résultat.' : words.empty}</Nothing> : (
        <ul className="divide-y border-y">
          {shown.map((item) => {
            const image = props.image?.(item)
            const warning = warn(item)
            return (
              <li key={item.id} className="flex items-center gap-4 pr-2 hover:bg-muted/50">
                <Link to={`${path}/${item.id}${search}`} onClick={() => (scroll.current = window.scrollY)} className="flex flex-1 min-w-0 items-center gap-4 py-3 pl-2">
                  {props.image && (
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded bg-muted">
                      {image && <img src={image.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{name(item)}</span>
                    <span className="block truncate text-sm text-muted-foreground">{props.detail(item)}</span>
                    {warning && (
                      <span className="mt-0.5 flex items-center gap-1.5 text-sm text-amber-700">
                        <TriangleAlert className="h-3.5 w-3.5 shrink-0" />{warning}
                      </span>
                    )}
                  </span>
                </Link>
                <label className="flex items-center gap-3 text-sm text-muted-foreground">
                  <span className="hidden sm:block">{item.published ? 'En ligne' : 'Brouillon'}</span>
                  <Switch aria-label={`${name(item)} en ligne`} checked={item.published} onCheckedChange={() => toggle(item)} />
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
