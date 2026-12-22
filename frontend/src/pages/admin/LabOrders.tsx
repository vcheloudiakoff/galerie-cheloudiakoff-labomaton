import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { notifyError } from '@/components/ui/toaster'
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

export function AdminLabOrders() {
  const [orders, setOrders] = useState<LabOrder[]>()
  const [selectedId, setSelectedId] = useState<string>()

  useEffect(() => {
    adminApi.listLabOrders().then(setOrders).catch((error) => {
      notifyError(error)
      setOrders([])
    })
  }, [])

  const setStatus = async (id: string, status: LabStatus) => {
    try {
      const updated = await adminApi.updateLabOrderStatus(id, status)
      setOrders((list) => list?.map((o) => (o.id === id ? updated : o)))
    } catch (error) {
      notifyError(error)
    }
  }

  const selected = orders?.find((o) => o.id === selectedId)

  return (
    <>
      <Helmet><title>Commandes - Admin</title></Helmet>
      <h1 className="text-2xl font-semibold mb-6">Commandes</h1>
      {!orders ? (
        <p className="text-muted-foreground" role="status">Chargement…</p>
      ) : !orders.length ? (
        <p className="text-muted-foreground">Aucune commande pour le moment.</p>
      ) : (
        <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)] gap-8 items-start">
          <ul className="space-y-2">
            {orders.map((order) => (
              <li key={order.id}>
                <button
                  type="button" aria-pressed={order.id === selectedId} onClick={() => setSelectedId(order.id)}
                  className={cn('w-full text-left border rounded-md p-4 hover:bg-muted/50', order.id === selectedId && 'border-foreground')}
                >
                  <span className="flex justify-between gap-3 font-medium"><span className="truncate">{order.name}</span><span>{euros(order.total_cents)}</span></span>
                  <span className="flex justify-between gap-3 text-sm text-muted-foreground mt-1">
                    <span>{orderNumber(order.number)}, {formatDate(order.created_at, { day: 'numeric', month: 'short' })}</span>
                    <span className={cn(order.status === 'new' && 'text-foreground font-medium')}>{statusLabels[order.status]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <section className="border rounded-md p-5" aria-label={orderNumber(selected.number)}>
              <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                <div className="text-sm space-y-1">
                  <h2 className="text-lg font-semibold">{selected.name}</h2>
                  <p><a className="underline underline-offset-4" href={`mailto:${selected.email}?subject=${encodeURIComponent(`Votre commande ${orderNumber(selected.number)}`)}`}>{selected.email}</a></p>
                  {selected.phone && <p><a href={`tel:${selected.phone}`}>{selected.phone}</a></p>}
                  <p>{selected.delivery === 'pickup' ? 'Retrait à la galerie' : `Livraison : ${selected.address}, ${selected.postal_code} ${selected.city}`}</p>
                  <p><a className="underline underline-offset-4" href={`/labomaton/commande/${selected.token}`} target="_blank" rel="noopener noreferrer">Page de suivi du client</a></p>
                </div>
                <label className="text-sm">
                  <span className="block text-muted-foreground mb-1">État</span>
                  <select
                    value={selected.status} onChange={(e) => setStatus(selected.id, e.target.value as LabStatus)}
                    className="h-10 rounded-md border border-input bg-background px-3"
                  >
                    {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              </div>
              {selected.note && <p className="bg-muted rounded-md p-4 text-sm mb-5 whitespace-pre-wrap">{selected.note}</p>}
              <ul>
                {selected.items.map((item, i) => (
                  <Item key={`${selected.id}-${i}`} item={item} reference={`${orderNumber(selected.number)}-${i + 1}`} />
                ))}
              </ul>
              <p className="border-t pt-4 text-right">
                {selected.shipping_cents > 0 && <span className="block text-sm text-muted-foreground">Livraison : {euros(selected.shipping_cents)}</span>}
                Total : {euros(selected.total_cents)}
              </p>
            </section>
          )}
        </div>
      )}
    </>
  )
}
