import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { adminApi } from '@/api/client'
import { ask } from '@/components/admin/Confirm'
import { Failed, Nothing, PageHead, Segments, Select, Split, splitRow, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { notifyError } from '@/components/ui/toaster'
import { refreshBadges } from '@/hooks/useBadges'
import { cm, euros, orderNumber, statusLabels, type LabOrder, type LabOrderItem, type LabStatus } from '@/lib/lab'
import { cutPicture, whole } from '@/lib/labScene'
import { cn, formatDate } from '@/lib/utils'

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Tourne et recadre la photo d'origine, en pleine définition, comme le client l'a choisi. */
async function cropped(blob: Blob, item: LabOrderItem): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const canvas = cutPicture(bitmap, item.rotation, item.crop)
  bitmap.close()
  return new Promise((done, fail) =>
    canvas.toBlob((out) => (out ? done(out) : fail(new Error('Le recadrage a échoué.'))), 'image/jpeg', 0.97)
  )
}

function Item({ item, reference }: { item: LabOrderItem; reference: string }) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string }>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stale = false
    adminApi.getLabPhoto(item.photo_id)
      .then(async (blob) => {
        const bitmap = await createImageBitmap(blob)
        const preview = cutPicture(bitmap, item.rotation, whole, Math.min(1, 480 / Math.max(bitmap.width, bitmap.height)))
        bitmap.close()
        if (!stale) setPhoto({ blob, url: preview.toDataURL('image/jpeg', 0.85) })
      })
      .catch(notifyError)
    return () => {
      stale = true
    }
  }, [item.photo_id, item.rotation])

  const { crop } = item
  const save = async () => {
    if (!photo) return
    setBusy(true)
    try {
      download(await cropped(photo.blob, item), `${reference}_${item.width_mm / 10}x${item.height_mm / 10}cm_x${item.quantity}.jpg`)
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-5 border-t flex flex-col sm:flex-row gap-5">
      <div className="w-40 shrink-0">
        {photo && (
          <div className="relative overflow-hidden">
            <img src={photo.url} alt={item.filename} className="block w-full" />
            {/* Ce qui est hors du cadre choisi est assombri. */}
            <div
              className="absolute outline outline-[999px] outline-black/55"
              style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
            />
          </div>
        )}
      </div>
      <div className="flex-1 text-sm space-y-1">
        <p className="text-base font-medium">{item.quantity} × {cm(item.width_mm)} × {cm(item.height_mm)} cm</p>
        <p>{item.paper}</p>
        <p>{item.frame ?? 'Sans cadre'}{item.mat_mm > 0 && `, passe-partout ${cm(item.mat_mm)} cm`}</p>
        <p className="text-muted-foreground">{item.dpi} points par pouce, {euros(item.unit_cents)} l'unité</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button size="sm" disabled={!photo || busy} onClick={save}>{busy ? 'Préparation…' : 'Fichier à imprimer'}</Button>
          <Button size="sm" variant="outline" disabled={!photo} onClick={() => photo && download(photo.blob, item.filename)}>
            Photo d'origine
          </Button>
        </div>
      </div>
    </li>
  )
}

/** L'étape suivante d'une commande, et le bouton qui y mène. */
function nextStep(order: LabOrder): { status: LabStatus; action: string } | undefined {
  switch (order.status) {
    case 'new': return { status: 'confirmed', action: 'Confirmer la commande' }
    case 'confirmed': return { status: 'production', action: 'Lancer la fabrication' }
    case 'production': return { status: 'ready', action: order.delivery === 'pickup' ? 'Marquer comme prête' : 'Marquer comme expédiée' }
    case 'ready': return { status: 'done', action: 'Terminer' }
  }
}

function Detail({ order, onStatus }: { order: LabOrder; onStatus: (status: LabStatus) => void }) {
  const reference = orderNumber(order.number)
  const next = nextStep(order)
  const link = 'underline underline-offset-4'
  return (
    <section aria-label={reference}>
      <Link to="/admin/commandes" className="lg:hidden inline-flex items-center gap-1 text-sm text-muted-foreground mb-4">
        <ChevronLeft className="h-4 w-4" />Commandes
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">{order.name}</h2>
          <p className="text-sm text-muted-foreground">{reference}, {formatDate(order.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select aria-label="État" value={order.status} onChange={(e) => onStatus(e.target.value as LabStatus)}>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          {next && <Button onClick={() => onStatus(next.status)}>{next.action}</Button>}
        </div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Le client voit cet état sur <a className={link} href={`/labomaton/commande/${order.token}`} target="_blank" rel="noopener noreferrer">sa page de suivi</a>. Aucun email ne lui est envoyé.
      </p>
      <dl className="my-6 grid sm:grid-cols-2 gap-4 rounded-md bg-muted/60 p-4 text-sm">
        <div>
          <dt className="text-muted-foreground">Contact</dt>
          <dd><a className={link} href={`mailto:${order.email}?subject=${encodeURIComponent(`Votre commande ${reference}`)}`}>{order.email}</a></dd>
          {order.phone && <dd><a className={link} href={`tel:${order.phone}`}>{order.phone}</a></dd>}
        </div>
        <div>
          <dt className="text-muted-foreground">{order.delivery === 'pickup' ? 'Retrait' : 'Livraison'}</dt>
          <dd>{order.delivery === 'pickup' ? 'À la galerie' : <>{order.address}<br />{order.postal_code} {order.city}</>}</dd>
        </div>
        {order.note && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Message du client</dt>
            <dd className="whitespace-pre-wrap">{order.note}</dd>
          </div>
        )}
      </dl>
      <ul>
        {order.items.map((item, i) => <Item key={`${order.id}-${i}`} item={item} reference={`${reference}-${i + 1}`} />)}
      </ul>
      <p className="border-t pt-4 text-right">
        {order.shipping_cents > 0 && <span className="block text-sm text-muted-foreground">Livraison : {euros(order.shipping_cents)}</span>}
        <span className="font-medium">Total : {euros(order.total_cents)}</span>
      </p>
    </section>
  )
}

const closed = (order: LabOrder) => order.status === 'done' || order.status === 'cancelled'

export function AdminLabOrders() {
  const { id } = useParams()
  const [orders, setOrders] = useState<LabOrder[]>()
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState<'open' | 'closed'>()

  const load = () => {
    setFailed(false)
    adminApi.listLabOrders().then(setOrders).catch(() => setFailed(true))
  }
  useEffect(load, [])

  const setStatus = async (order: LabOrder, status: LabStatus) => {
    if (status === 'cancelled' && !(await ask({ title: 'Annuler cette commande ?', text: 'Le client le verra sur sa page de suivi.', action: 'Annuler la commande' }))) return
    try {
      const updated = await adminApi.updateLabOrderStatus(order.id, status)
      setOrders((list) => list?.map((o) => (o.id === order.id ? updated : o)))
      refreshBadges()
    } catch (error) {
      notifyError(error)
    }
  }

  const selected = orders?.find((o) => o.id === id)
  const shownView = view ?? (selected && closed(selected) ? 'closed' : 'open')
  const shown = orders?.filter((o) => closed(o) === (shownView === 'closed')) ?? []

  return (
    <>
      <PageHead title="Commandes" />
      {failed ? <Failed onRetry={load} /> : !orders ? <Waiting /> : !orders.length ? <Nothing>Aucune commande pour le moment.</Nothing> : (
        <Split
          list={
            <>
              <Segments
                label="Afficher" value={shownView} onChange={setView}
                options={[{ value: 'open', label: 'En cours' }, { value: 'closed', label: 'Terminées' }]}
              />
              {!shown.length && <Nothing>Aucune commande ici.</Nothing>}
              <ul className="mt-3 -mx-3 space-y-0.5">
                {shown.map((order) => (
                  <li key={order.id}>
                    <Link to={`/admin/commandes/${order.id}`} aria-current={order.id === id || undefined} className={splitRow(order.id === id)}>
                      <span className="flex justify-between gap-3 font-medium"><span className="truncate">{order.name}</span><span>{euros(order.total_cents)}</span></span>
                      <span className="flex justify-between gap-3 text-sm text-muted-foreground mt-0.5">
                        <span>{orderNumber(order.number)}, {formatDate(order.created_at, { day: 'numeric', month: 'short', year: undefined })}</span>
                        <span className={cn(order.status === 'new' && 'text-foreground font-medium')}>{statusLabels[order.status]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          }
          detail={selected && <Detail order={selected} onStatus={(status) => setStatus(selected, status)} />}
        />
      )}
    </>
  )
}
