import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

type Toast = { id: number; text: string; error: boolean }

let push: ((toast: Toast) => void) | undefined
let nextId = 0

export function notify(text: string) {
  push?.({ id: nextId++, text, error: false })
}

export function notifyError(error: unknown) {
  console.error(error)
  push?.({
    id: nextId++,
    text: error instanceof Error ? error.message : 'Une erreur est survenue, réessayez.',
    error: true,
  })
}

/** Affiche les messages de `notify` et `notifyError`. À monter une seule fois. */
export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    push = (toast) => {
      setToasts((list) => [...list, toast])
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), toast.error ? 7000 : 3000)
    }
    return () => {
      push = undefined
    }
  }, [])

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] space-y-2" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.error ? 'alert' : 'status'}
          className={cn(
            'px-4 py-3 rounded-md text-sm shadow-md sm:max-w-sm',
            toast.error ? 'bg-destructive text-destructive-foreground' : 'bg-primary text-primary-foreground'
          )}
        >
          {toast.text}
        </div>
      ))}
    </div>
  )
}
