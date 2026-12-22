import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** Remonte en haut à chaque nouvelle page, sauf avec le bouton « retour ». */
export function ScrollToTop() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0)
  }, [pathname, type])
  return null
}
