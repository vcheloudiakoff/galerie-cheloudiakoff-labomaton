import { useEffect, useState } from 'react'

/** Charge des données et relance le chargement quand `key` change. */
export function useLoad<T>(load: () => Promise<T>, key = '') {
  const [state, setState] = useState<{ key: string; data?: T; error?: Error }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    load()
      .then((data) => !stale && setState({ key, data }))
      .catch((error: Error) => !stale && setState({ key, error }))
    return () => {
      stale = true
    }
    // `load` est recréé à chaque rendu : seul `key` décide d'un rechargement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const current = state?.key === key ? state : undefined
  return {
    data: current?.data,
    error: current?.error,
    loading: !current,
    retry: () => {
      setState(undefined)
      setAttempt((n) => n + 1)
    },
  }
}
