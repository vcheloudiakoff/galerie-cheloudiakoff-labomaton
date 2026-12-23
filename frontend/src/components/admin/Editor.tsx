import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { notify, notifyError } from '@/components/ui/toaster'
import { useUnsaved } from './Confirm'

/** Barre toujours visible en haut d'un formulaire. */
export function SaveBar({ children, busy, dirty }: { children: ReactNode; busy: boolean; dirty: boolean }) {
  return (
    <div className="sticky top-14 md:top-0 z-30 -mx-5 md:-mx-10 -mt-6 md:-mt-8 mb-8 flex items-center gap-3 border-b bg-background px-5 md:px-10 py-3">
      <div className="min-w-0 flex-1">{children}</div>
      {dirty && <span className="hidden sm:block text-sm text-muted-foreground">Non enregistré</span>}
      <Button type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
    </div>
  )
}

export type Fields<V> = (values: V, set: (change: Partial<V>) => void) => ReactNode

/** Formulaire d'un élément : champs à gauche, publication et compléments à droite. */
export function Editor<V extends object>({ title, back, backLabel, initial, onSave, onDelete, href, main, side }: {
  title: string
  back: string
  backLabel: string
  initial: V
  onSave: (values: V) => Promise<unknown>
  /** Renvoie `true` si l'élément a été supprimé. */
  onDelete?: () => Promise<boolean>
  /** Page publique de l'élément, s'il est en ligne. */
  href?: string
  main: Fields<V>
  side?: Fields<V>
}) {
  const navigate = useNavigate()
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const saved = useRef(JSON.stringify(initial))
  const dirty = JSON.stringify(values) !== saved.current
  const leaving = useUnsaved(dirty)
  const set = (change: Partial<V>) => setValues((current) => ({ ...current, ...change }))
  const published = 'published' in values ? Boolean(values.published) : undefined

  const leave = () => {
    leaving.current = true
    navigate(back)
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await onSave(values)
      notify('Enregistré')
      leave()
    } catch (error) {
      notifyError(error)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <Helmet><title>{`${title} - Admin`}</title></Helmet>
      <SaveBar busy={busy} dirty={dirty}>
        <Link to={back} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />{backLabel}
        </Link>
        <h1 className="truncate font-semibold">{title}</h1>
      </SaveBar>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_18rem] gap-8 lg:gap-12 items-start">
        <div className="space-y-6">{main(values, set)}</div>
        <div className="space-y-6">
          {published !== undefined && (
            <label className="flex items-center justify-between gap-4 rounded-md bg-muted/60 p-4">
              <span>
                <span className="block text-sm font-medium">En ligne</span>
                <span className="block text-sm text-muted-foreground">{published ? 'Visible sur le site' : 'Brouillon, invisible sur le site'}</span>
              </span>
              <Switch aria-label="En ligne" checked={published} onCheckedChange={(next) => set({ published: next } as unknown as Partial<V>)} />
            </label>
          )}
          {side?.(values, set)}
          {(href || onDelete) && (
            <div className="space-y-1 border-t pt-4 -mx-3">
              {href && (
                <Button asChild variant="ghost" size="sm" className="w-full justify-start">
                  <a href={href} target="_blank" rel="noopener noreferrer"><ExternalLink />Voir sur le site</a>
                </Button>
              )}
              {onDelete && (
                <Button
                  type="button" variant="ghost" size="sm" className="w-full justify-start text-red-700 hover:text-red-700"
                  onClick={async () => (await onDelete()) && leave()}
                >
                  Supprimer
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </form>
  )
}
