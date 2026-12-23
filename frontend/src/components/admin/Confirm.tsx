import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import * as Alert from '@radix-ui/react-alert-dialog'
import { Button } from '@/components/ui/button'

type Question = { title: string; text?: string; action: string }
type Pending = Question & { answer: (yes: boolean) => void }

let show: ((pending: Pending) => void) | undefined

/** Demande une confirmation et attend la réponse. */
export const ask = (question: Question) =>
  new Promise<boolean>((answer) => (show ? show({ ...question, answer }) : answer(false)))

/** Affiche les questions de `ask`. À monter une seule fois. */
export function Confirm() {
  const [pending, setPending] = useState<Pending>()

  useEffect(() => {
    show = setPending
    return () => {
      show = undefined
    }
  }, [])

  const reply = (yes: boolean) => {
    pending?.answer(yes)
    setPending(undefined)
  }

  return (
    <Alert.Root open={!!pending} onOpenChange={(open) => !open && reply(false)}>
      <Alert.Portal>
        <Alert.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <Alert.Content className="fixed left-1/2 top-1/2 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-background p-6 shadow-xl">
          <Alert.Title className="font-semibold">{pending?.title}</Alert.Title>
          <Alert.Description className="mt-2 text-sm text-muted-foreground whitespace-pre-line">{pending?.text}</Alert.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Alert.Cancel asChild><Button variant="outline">Annuler</Button></Alert.Cancel>
            <Button variant="destructive" onClick={() => reply(true)}>{pending?.action}</Button>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  )
}

/**
 * Prévient avant de quitter une page dont la saisie n'est pas enregistrée.
 * Mettre la référence renvoyée à `true` pour partir sans question.
 */
export function useUnsaved(dirty: boolean) {
  const leaving = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    ask({
      title: 'Quitter sans enregistrer ?',
      text: 'Vos modifications seront perdues.',
      action: 'Quitter sans enregistrer',
    }).then((yes) => (yes ? blocker.proceed() : blocker.reset()))
    // Une seule question par blocage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => !leaving.current && event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return leaving
}
