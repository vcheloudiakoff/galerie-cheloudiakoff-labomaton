import { useEffect, useState } from 'react'
import { adminApi } from '@/api/client'

const CHANGED = 'admin:badges'

/** À appeler après avoir traité un message ou une commande. */
export const refreshBadges = () => window.dispatchEvent(new Event(CHANGED))

/** Nombre de messages et de commandes à traiter, pour le menu. */
export function useBadges(active: boolean) {
  const [counts, setCounts] = useState({ messages: 0, orders: 0 })
  useEffect(() => {
    if (!active) return
    const load = () =>
      Promise.all([adminApi.listMessages(), adminApi.listLabOrders()])
        .then(([messages, orders]) => setCounts({
          messages: messages.filter((m) => m.status === 'new').length,
          orders: orders.filter((o) => o.status === 'new').length,
        }))
        // Simple indication : les pages concernées affichent leurs propres erreurs.
        .catch(() => {})
    load()
    window.addEventListener(CHANGED, load)
    window.addEventListener('focus', load)
    return () => {
      window.removeEventListener(CHANGED, load)
      window.removeEventListener('focus', load)
    }
  }, [active])
  return counts
}
