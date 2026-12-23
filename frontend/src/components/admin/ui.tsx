import { cloneElement, useId, type ReactElement, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Helmet } from 'react-helmet-async'
import { NavLink } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type Tab = { to: string; label: string }

export function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <nav className="flex gap-6 border-b mt-4" aria-label="Sections">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to} to={tab.to}
          className={({ isActive }) =>
            cn('-mb-px border-b-2 py-2.5 text-sm', isActive ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

export function PageHead({ title, tabs, children }: { title: string; tabs?: Tab[]; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <Helmet><title>{`${title} - Admin`}</title></Helmet>
      <div className="flex flex-wrap items-center justify-between gap-3 min-h-10">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
      {tabs && <Tabs tabs={tabs} />}
    </header>
  )
}

export const Waiting = () => <p className="py-12 text-center text-muted-foreground" role="status">Chargement…</p>

export function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-12 text-center" role="alert">
      <p className="text-muted-foreground mb-4">Le chargement a échoué.</p>
      <Button variant="outline" onClick={onRetry}>Réessayer</Button>
    </div>
  )
}

export const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="py-12 text-center text-muted-foreground">{children}</p>
)

export function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative flex-1 min-w-[12rem]">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input type="search" aria-label="Rechercher" placeholder="Rechercher" value={value} onChange={(e) => onChange(e.target.value)} className="pl-9" />
    </div>
  )
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn('h-10 rounded-md border border-input bg-background px-3 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2', className)}
      {...props}
    />
  )
}

/** Choix exclusif, toujours visible. */
export function Segments<K extends string>({ value, onChange, options, label }: {
  value: K
  onChange: (value: K) => void
  options: { value: K; label: string }[]
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}
          className={cn('h-8 whitespace-nowrap rounded px-3 text-sm', option.value === value ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Libellé et aide reliés au champ qu'ils décrivent. */
export function Field({ label, hint, className, children }: {
  label: string
  hint?: string
  className?: string
  children: ReactElement<{ id?: string; 'aria-describedby'?: string }>
}) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium mb-1.5">{label}</label>
      {cloneElement(children, { id, 'aria-describedby': hint && `${id}-aide` })}
      {hint && <p id={`${id}-aide`} className="text-xs text-muted-foreground mt-1.5">{hint}</p>}
    </div>
  )
}

/** Liste à gauche, détail à droite. Sur mobile, le détail remplace la liste. */
export function Split({ list, detail }: { list: ReactNode; detail?: ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10 items-start">
      <div className={cn(detail && 'hidden lg:block')}>{list}</div>
      {detail ?? <p className="hidden lg:block py-12 text-center text-muted-foreground">Choisissez un élément dans la liste.</p>}
    </div>
  )
}

export const splitRow = (selected: boolean) =>
  cn('block w-full text-left rounded-md px-3 py-3 hover:bg-muted/60', selected && 'bg-muted')

/** Texte sans accents ni majuscules, pour chercher. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
