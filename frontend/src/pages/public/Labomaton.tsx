import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { publicApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CartLink } from '@/components/lab/CartLink'
import { Scene } from '@/components/lab/Scene'
import { LoadError, Loading, Seo } from '@/components/public/ui'
import { useLoad } from '@/hooks/useLoad'
import { centered, cropFor, type LabCatalog } from '@/lib/lab'
import { walls, type SceneSpec } from '@/lib/labScene'

const waitlistSchema = z.object({
  email: z.string().email('Email invalide'),
})

type WaitlistForm = z.infer<typeof waitlistSchema>

const features = [
  {
    title: 'Imprimé à la galerie',
    description: 'Nous imprimons nous-mêmes, à Belfort, sur une imprimante professionnelle.',
  },
  {
    title: 'Papiers fine art',
    description: 'Mat, satiné ou brillant : des papiers choisis pour leur rendu et leur tenue dans le temps.',
  },
  {
    title: 'Encadrement',
    description: 'Des cadres Nielsen en bois ou en aluminium, avec ou sans passe-partout.',
  },
  {
    title: 'Retrait ou livraison',
    description: 'À récupérer à la galerie, ou livré partout en France.',
  },
]

function Waitlist() {
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WaitlistForm>({
    resolver: zodResolver(waitlistSchema),
  })

  const onSubmit = async (data: WaitlistForm) => {
    try {
      setError(null)
      await publicApi.joinWaitlist(data.email, 'labomaton-page')
      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue')
    }
  }

  return (
    <>
          {submitted ? (
            <p role="status" className="font-medium">C'est noté, nous vous préviendrons du lancement.</p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="max-w-md">
              <div className="flex gap-2">
                <Input
                  type="email"
                  {...register('email')}
                  placeholder="Votre email"
                  aria-label="Votre email"
                />
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? '...' : "S'inscrire"}
                </Button>
              </div>
              {errors.email && (
                <p className="text-sm text-destructive mt-2">{errors.email.message}</p>
              )}
              {error && (
                <p className="text-sm text-destructive mt-2">{error}</p>
              )}
              <p className="text-sm text-muted-foreground mt-3">
                Inscrivez-vous pour être informé du lancement.
              </p>
            </form>
          )}
    </>
  )
}

/** Photo de la galerie, encadrée et accrochée à taille réelle. */
function Example({ catalog, image }: { catalog: LabCatalog; image?: string }) {
  const [picture, setPicture] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    if (!image) return
    const img = new Image()
    img.onload = () => setPicture(img)
    img.src = image
  }, [image])

  const spec = useMemo<SceneSpec>(() => {
    const print = { width: 700, height: 1000 }
    return {
      picture, print, view: 'room', wall: walls[0].color, finish: 'mat', mat: 50,
      frame: catalog.frames.find((f) => f.material === 'wood') ?? catalog.frames[0] ?? null,
      crop: picture ? cropFor(picture, print, centered) : { x: 0, y: 0, w: 1, h: 1 },
    }
  }, [picture, catalog])

  return <Scene spec={spec} label="Exemple de tirage encadré, accroché au mur" className="h-[60vh] min-h-[360px] lg:h-[calc(100vh-4rem)] lg:max-h-[820px]" />
}

export function Labomaton() {
  const { data, loading, retry } = useLoad(async () => {
    const [catalog, page] = await Promise.all([
      publicApi.getLabCatalog(),
      publicApi.getPage('accueil').catch(() => null),
    ])
    return { catalog, image: page?.hero?.url }
  })
  if (loading) return <Loading />
  if (!data) return <LoadError onRetry={retry} />
  const { open } = data.catalog

  return (
    <div className="-mb-12">
      <Seo title="Labomaton" description="Imprimez et encadrez vos photos à la Galerie Cheloudiakoff, à Belfort." />

      <section className="grid lg:grid-cols-2 border-b">
        <div className="flex flex-col justify-center px-6 py-14 md:px-16 lg:py-20">
          <div className="flex items-center justify-between gap-4 mb-4 text-sm text-muted-foreground">
            {open ? "L'atelier d'impression de la galerie" : 'Bientôt disponible'}
            {open && <CartLink />}
          </div>
          <h1 className="font-serif text-5xl md:text-6xl mb-6">Labomaton</h1>
          <p className="text-lg text-muted-foreground max-w-md mb-10">
            Votre photo, imprimée sur un beau papier et encadrée comme une œuvre.
          </p>
          {open ? (
            <div>
              <Button size="lg" asChild><Link to="/labomaton/creer">Créer mon tirage</Link></Button>
            </div>
          ) : (
            <Waitlist />
          )}
          <p className="mt-8">
            <Link to="/labomaton/comment-ca-marche" className="underline underline-offset-4 hover:no-underline">Comment ça marche ?</Link>
          </p>
        </div>
        <Example catalog={data.catalog} image={data.image} />
      </section>

      <section className="container py-16 md:py-20 grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
        {features.map((feature) => (
          <div key={feature.title}>
            <h2 className="font-medium mb-2">{feature.title}</h2>
            <p className="text-sm text-muted-foreground">{feature.description}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
