import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Media } from '@/types'

export function Seo({ title, description }: { title: string; description?: string }) {
  return (
    <Helmet>
      <title>{`${title} – Galerie Cheloudiakoff`}</title>
      {description && <meta name="description" content={description} />}
    </Helmet>
  )
}

export function Page({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="container py-12 md:py-16">
      {title && <h1 className="font-serif text-3xl md:text-4xl mb-10">{title}</h1>}
      {children}
    </div>
  )
}

export function Loading() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center" role="status">
      <div className="animate-spin rounded-full h-6 w-6 border-b border-primary" />
      <span className="sr-only">Chargement…</span>
    </div>
  )
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 text-center px-6">
      <p className="text-muted-foreground">Le contenu n'a pas pu être chargé.</p>
      <Button variant="outline" onClick={onRetry}>Réessayer</Button>
    </div>
  )
}

export function NotFound({
  title = 'Page introuvable',
  to = '/',
  label = "Retour à l'accueil",
}: {
  title?: string
  to?: string
  label?: string
}) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 text-center px-6">
      <Seo title={title} />
      <h1 className="font-serif text-2xl md:text-3xl">{title}</h1>
      <Button variant="outline" asChild>
        <Link to={to}>{label}</Link>
      </Button>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>
}

/** Vignette : image, titre, quelques lignes. Cliquable si `to` est fourni. */
export function Tile({
  to,
  image,
  title,
  lines = [],
  whole = false,
  wide = false,
  children,
}: {
  to?: string
  image?: Media | null
  title: string
  lines?: (string | number | null | undefined)[]
  /** Montre l'image entière, sans la rogner (œuvres). */
  whole?: boolean
  /** Format paysage ; sans image, seul le texte est affiché. */
  wide?: boolean
  children?: ReactNode
}) {
  const content = (
    <>
      {(image || !wide) && <div className={cn('bg-muted overflow-hidden mb-3', wide ? 'aspect-[3/2]' : 'aspect-square')}>
        {image ? (
          <img
            src={image.url}
            alt={image.alt || title}
            loading="lazy"
            className={cn(
              'w-full h-full transition-opacity duration-300 group-hover:opacity-85',
              whole ? 'object-contain p-4' : 'object-cover'
            )}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-serif text-5xl text-muted-foreground/50">
            {title[0]}
          </div>
        )}
      </div>}
      <h3 className="font-medium leading-snug group-hover:underline underline-offset-4">{title}</h3>
      {lines.filter(Boolean).map((line, i) => (
        <p key={i} className="text-sm text-muted-foreground mt-0.5">{line}</p>
      ))}
    </>
  )
  return (
    <div>
      {to ? <Link to={to} className="group block">{content}</Link> : content}
      {children}
    </div>
  )
}

export const grid = 'grid grid-cols-2 lg:grid-cols-4 gap-x-4 md:gap-x-6 gap-y-10'
export const gridWide = 'grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10'
