import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...options,
  })
}

export function formatDateRange(start: string, end?: string | null): string {
  const startDate = formatDate(start)
  if (!end) return `À partir du ${startDate}`
  const endDate = formatDate(end)
  if (startDate === endDate) return `Le ${startDate}`
  return `Du ${startDate} au ${endDate}`
}

/** Situe un événement par rapport à maintenant. Sans date de fin, il reste en cours. */
export function eventPeriod(
  event: { start_at: string; end_at: string | null },
  now = new Date()
): 'upcoming' | 'current' | 'past' {
  if (new Date(event.start_at) > now) return 'upcoming'
  return event.end_at && new Date(event.end_at) < now ? 'past' : 'current'
}

/** Date ISO (UTC) vers la valeur d'un champ `datetime-local` (heure locale). */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
