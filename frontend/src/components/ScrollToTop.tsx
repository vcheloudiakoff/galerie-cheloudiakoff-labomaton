import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** Remonte en haut à chaque nouvelle page, sauf avec « retour » ou l'état `keepScroll`. */
export function ScrollToTop() {
  const { pathname, state } = useLocation()
  const keep = !!(state as { keepScroll?: boolean } | null)?.keepScroll
  const type = useNavigationType()
  useEffect(() => {
    if (type !== 'POP' && !keep) window.scrollTo(0, 0)
  }, [pathname, type, keep])
  return null
}
