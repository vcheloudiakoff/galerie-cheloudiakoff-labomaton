import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ApiError, publicApi } from '@/api/client'
import { Quantity } from '@/components/lab/Quantity'
import { LoadError, Loading, Page, Seo } from '@/components/public/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useLoad } from '@/hooks/useLoad'
import { useGallery } from '@/lib/gallery'
import { cm, euros, printSize, shippingFor } from '@/lib/lab'
import { cart, resolve, useCart } from '@/lib/labCart'

const schema = z
  .object({
    name: z.string().trim().min(1, 'Indiquez votre nom'),
    email: z.string().trim().email('Email invalide'),
    phone: z.string().trim(),
    delivery: z.enum(['pickup', 'shipping']),
    address: z.string().trim(),
    postal_code: z.string().trim(),
    city: z.string().trim(),
    note: z.string().trim(),
  })
  .superRefine((form, ctx) => {
    if (form.delivery !== 'shipping') return
    const need = (path: string, valid: boolean, message: string) =>
      valid || ctx.addIssue({ code: 'custom', path: [path], message })
    need('address', !!form.address, 'Indiquez votre adresse')
    need('postal_code', /^\d{5}$/.test(form.postal_code), 'Code postal à 5 chiffres')
    need('city', !!form.city, 'Indiquez votre ville')
  })
type Form = z.infer<typeof schema>

export function LabCart() {
  const { data: catalog, loading, retry } = useLoad(publicApi.getLabCatalog)
  const items = useCart()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', delivery: 'pickup', address: '', postal_code: '', city: '', note: '' },
  })
  const delivery = watch('delivery')
  const gallery = useGallery()

  if (loading) return <Loading />
  if (!catalog) return <LoadError onRetry={retry} />
  if (!catalog.open) return <Navigate to="/labomaton" replace />

  const lines = items.map((item) => ({ item, product: resolve(catalog, item) }))
  const outdated = lines.some((line) => !line.product)
  const subtotal = lines.reduce((sum, { item, product }) => sum + (product?.unit ?? 0) * item.quantity, 0)
  const framed = lines.some((line) => line.product?.frame)
  const shipping = shippingFor(catalog.settings, delivery, framed)

  const submit = async (form: Form) => {
    setError(null)
    const ship = form.delivery === 'shipping'
    try {
      const order = await publicApi.createLabOrder({
        name: form.name,
        email: form.email,
        phone: form.phone || null,
        delivery: form.delivery,
        address: ship ? form.address : null,
        postal_code: ship ? form.postal_code : null,
        city: ship ? form.city : null,
        note: form.note || null,
        total_cents: subtotal + shipping,
        items: items.map((item) => ({
          photo_id: item.photoId, format_id: item.formatId, landscape: item.landscape, paper_id: item.paperId,
          frame_id: item.frameId, mat: item.mat, rotation: item.rotation, crop: item.crop, quantity: item.quantity,
        })),
      })
      // On quitte la page avant de vider le panier, pour ne pas afficher « panier vide ».
      navigate(`/labomaton/commande/${order.token}`, { state: { justOrdered: true } })
      cart.clear()
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0
      if (status === 409) {
        retry()
        setError('Les tarifs ou les produits viennent de changer. Vérifiez votre panier puis envoyez à nouveau.')
      } else if (status === 404) {
        setError("Une de vos photos n'est plus disponible (elles sont gardées 7 jours). Retirez le tirage et recréez-le.")
      } else {
        setError(e instanceof Error ? e.message : 'Une erreur est survenue, réessayez.')
      }
    }
  }

  if (!items.length) {
    return (
      <Page title="Panier">
        <Seo title="Panier" />
        <p className="text-muted-foreground mb-6">Votre panier est vide.</p>
        <Button asChild><Link to="/labomaton/creer">Créer un tirage</Link></Button>
      </Page>
    )
  }

  const field = (name: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} className="mt-2" aria-invalid={!!errors[name]} {...props} {...register(name)} />
      {errors[name] && <p className="text-sm text-destructive mt-1">{errors[name]?.message}</p>}
    </div>
  )

  return (
    <Page title="Panier">
      <Seo title="Panier" />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_24rem] gap-12 items-start">
        <div>
          <ul className="border-t">
            {lines.map(({ item, product }) => (
              <li key={item.id} className="flex gap-4 sm:gap-6 py-6 border-b">
                {item.thumb && <img src={item.thumb} alt={`Aperçu de ${item.filename}`} className="w-24 h-24 sm:w-36 sm:h-36 shrink-0 object-cover" />}
                <div className="flex-1 min-w-0">
                  {product ? (
                    <>
                      <div className="flex justify-between gap-4">
                        <h2 className="font-medium">
                          Tirage {cm(printSize(product.format, item.landscape).width)} × {cm(printSize(product.format, item.landscape).height)} cm
                        </h2>
                        <p className="tabular-nums shrink-0">{euros(product.unit * item.quantity)}</p>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{product.paper.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {product.frame ? product.frame.name : 'Sans cadre'}{item.mat && ', avec passe-partout'}
                      </p>
                      <p className="text-sm text-muted-foreground truncate">{item.filename}</p>
                    </>
                  ) : (
                    <p className="text-destructive">Ce tirage n'est plus proposé, retirez-le pour continuer.</p>
                  )}
                  <div className="flex items-center gap-4 mt-3">
                    {product && <Quantity value={item.quantity} onChange={(q) => cart.setQuantity(item.id, q)} />}
                    <button type="button" onClick={() => cart.remove(item.id)} className="text-sm underline underline-offset-4 hover:no-underline">
                      Retirer
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="outline" className="mt-6" asChild>
            <Link to="/labomaton/creer">Ajouter un autre tirage</Link>
          </Button>
        </div>

        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="font-medium mb-3">Comment récupérer votre commande ?</legend>
            {([
              ['pickup', 'Retrait à la galerie', `${gallery.street}, ${gallery.city}`],
              ['shipping', 'Livraison en France', 'À votre adresse'],
            ] as const).map(([value, label, detail]) => (
              <label key={value} className="flex items-start gap-3 border rounded-md p-4 cursor-pointer has-[:checked]:border-foreground">
                <input type="radio" value={value} className="mt-1 accent-foreground" {...register('delivery')} />
                <span className="flex-1">
                  {label}
                  <span className="block text-sm text-muted-foreground">{detail}</span>
                </span>
                <span className="text-sm">
                  {value === 'pickup' ? 'Gratuit' : euros(shippingFor(catalog.settings, value, framed))}
                </span>
              </label>
            ))}
          </fieldset>
          {field('name', 'Nom', { autoComplete: 'name' })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
          {field('phone', 'Téléphone (facultatif)', { type: 'tel', autoComplete: 'tel' })}
          {delivery === 'shipping' && (
            <>
              {field('address', 'Adresse', { autoComplete: 'street-address' })}
              <div className="grid grid-cols-[8rem_1fr] gap-4">
                {field('postal_code', 'Code postal', { inputMode: 'numeric', autoComplete: 'postal-code' })}
                {field('city', 'Ville', { autoComplete: 'address-level2' })}
              </div>
            </>
          )}
          <div>
            <Label htmlFor="note">Une précision ? (facultatif)</Label>
            <Textarea id="note" rows={3} className="mt-2" {...register('note')} />
          </div>

          <dl className="border-t pt-5 space-y-2">
            <div className="flex justify-between text-sm"><dt>Tirages</dt><dd className="tabular-nums">{euros(subtotal)}</dd></div>
            <div className="flex justify-between text-sm"><dt>{delivery === 'pickup' ? 'Retrait' : 'Livraison'}</dt><dd className="tabular-nums">{shipping ? euros(shipping) : 'Gratuit'}</dd></div>
            <div className="flex justify-between text-lg pt-2"><dt>Total</dt><dd className="tabular-nums">{euros(subtotal + shipping)}</dd></div>
          </dl>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || outdated}>
            {isSubmitting ? 'Envoi…' : 'Envoyer ma demande'}
          </Button>
          <p className="text-sm text-muted-foreground">
            Vous ne payez rien maintenant. La galerie vérifie vos photos et vous contacte pour confirmer la commande et le règlement.
          </p>
        </form>
      </div>
    </Page>
  )
}
