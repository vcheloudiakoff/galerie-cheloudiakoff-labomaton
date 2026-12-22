import { Link, useLocation, useParams } from 'react-router-dom'
import { ApiError, publicApi } from '@/api/client'
import { LoadError, Loading, NotFound, Page, Seo } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { useLoad } from '@/hooks/useLoad'
import { cm, euros, orderNumber, statusLabels } from '@/lib/lab'
import { formatDate } from '@/lib/utils'

export function LabOrderPage() {
  const { token = '' } = useParams()
  const justOrdered = !!(useLocation().state as { justOrdered?: boolean } | null)?.justOrdered
  const { data: order, error, loading, retry } = useLoad(() => publicApi.getLabOrder(token), token)

  if (loading) return <Loading />
  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
    return <NotFound title="Commande introuvable" to="/labomaton" label="Retour à Labomaton" />
  }
  if (!order) return <LoadError onRetry={retry} />

  return (
    <Page title={justOrdered ? 'Merci, votre demande est envoyée' : `Commande ${orderNumber(order.number)}`}>
      <Seo title={`Commande ${orderNumber(order.number)}`} />
      <div className="max-w-2xl">
        {justOrdered && (
          <p className="text-lg mb-8">
            La galerie vérifie vos photos et vous contacte pour confirmer. Gardez l'adresse de cette page : elle vous permet de suivre votre commande.
          </p>
        )}
        <dl className="grid sm:grid-cols-3 gap-6 border-y py-6 mb-8">
          <div><dt className="text-sm text-muted-foreground">Commande</dt><dd>{orderNumber(order.number)}, le {formatDate(order.created_at)}</dd></div>
          <div><dt className="text-sm text-muted-foreground">État</dt><dd>{statusLabels[order.status]}</dd></div>
          <div><dt className="text-sm text-muted-foreground">Réception</dt><dd>{order.delivery === 'pickup' ? 'Retrait à la galerie' : 'Livraison'}</dd></div>
        </dl>
        <ul className="space-y-5 mb-8">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-6">
              <div>
                <p>{item.quantity} × tirage {cm(item.width_mm)} × {cm(item.height_mm)} cm</p>
                <p className="text-sm text-muted-foreground">
                  {item.paper}, {item.frame ?? 'sans cadre'}{item.mat_mm > 0 && ', avec passe-partout'}
                </p>
              </div>
              <p className="tabular-nums">{euros(item.unit_cents * item.quantity)}</p>
            </li>
          ))}
          {order.shipping_cents > 0 && (
            <li className="flex justify-between"><span>Livraison</span><span className="tabular-nums">{euros(order.shipping_cents)}</span></li>
          )}
          <li className="flex justify-between text-lg border-t pt-5"><span>Total</span><span className="tabular-nums">{euros(order.total_cents)}</span></li>
        </ul>
        <Button variant="outline" asChild><Link to="/labomaton/creer">Créer un autre tirage</Link></Button>
      </div>
    </Page>
  )
}
