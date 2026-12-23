import type { ReactNode } from 'react'
import * as Radix from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Fenêtre au-dessus de la page ; plein écran sur mobile. */
export function Dialog({ title, onClose, footer, className, children }: {
  title: string
  onClose: () => void
  footer?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Radix.Root open onOpenChange={(open) => !open && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-50 bg-black/40 animate-in fade-in" />
        <Radix.Content
          aria-describedby={undefined}
          className={cn(
            'fixed inset-0 z-50 flex flex-col bg-background shadow-xl focus:outline-none animate-in fade-in',
            'sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-3rem)] sm:max-w-4xl sm:max-h-[85vh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg',
            className
          )}
        >
          <div className="flex items-center justify-between gap-4 pl-5 pr-3 py-3 border-b">
            <Radix.Title className="font-semibold">{title}</Radix.Title>
            <Radix.Close aria-label="Fermer" className="h-10 w-10 flex items-center justify-center rounded-md hover:bg-accent">
              <X className="h-5 w-5" />
            </Radix.Close>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t p-4">{footer}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
