import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface RowActionsProps {
  published: boolean
  /** Page publique, proposée seulement si l'élément est publié. */
  href?: string
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Actions communes à toutes les listes de l'admin. */
export function RowActions({ published, href, onToggle, onEdit, onDelete }: RowActionsProps) {
  return (
    <div className="flex items-center gap-1 shrink-0 -my-1">
      <button
        type="button"
        onClick={onToggle}
        title={published ? 'Cliquer pour dépublier' : 'Cliquer pour publier'}
        className={cn(
          'mr-auto sm:mr-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs hover:bg-accent',
          !published && 'text-muted-foreground'
        )}
      >
        <span className={cn('h-1.5 w-1.5 rounded-full', published ? 'bg-green-600' : 'bg-muted-foreground/40')} />
        {published ? 'Publié' : 'Brouillon'}
      </button>
      {published && href && (
        <Button variant="ghost" size="icon" className="hidden sm:inline-flex" asChild>
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Voir sur le site" title="Voir sur le site">
            <ExternalLink />
          </a>
        </Button>
      )}
      <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label="Modifier" title="Modifier">
        <Pencil />
      </Button>
      <Button type="button" variant="ghost" size="icon" onClick={onDelete} aria-label="Supprimer" title="Supprimer">
        <Trash2 />
      </Button>
    </div>
  )
}
