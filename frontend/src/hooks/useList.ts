import { useEffect, useState } from 'react'
import { notifyError } from '@/components/ui/toaster'

/** Charge une liste d'appoint. `undefined` tant qu'elle n'est pas arrivée. `load` doit être stable. */
export function useList<T>(load: () => Promise<T[]>): T[] | undefined {
  const [items, setItems] = useState<T[]>()
  useEffect(() => {
    let stale = false
    load().then((list) => !stale && setItems(list)).catch(notifyError)
    return () => {
      stale = true
    }
  }, [load])
  return items
}

const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
export const sorted = <T extends { name: string }>(load: () => Promise<T[]>) => () => load().then(byName)
