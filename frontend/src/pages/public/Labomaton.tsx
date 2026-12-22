import { useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { publicApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const waitlistSchema = z.object({
  email: z.string().email('Email invalide'),
})

type WaitlistForm = z.infer<typeof waitlistSchema>

const features = [
  {
    title: 'Impression haute qualité',
    description: 'Impressions giclées sur papier fine art ou canvas, avec des encres pigmentaires durables.',
  },
  {
    title: 'Encadrement sur mesure',
    description: 'Large choix de cadres et de finitions pour sublimer vos tirages.',
  },
  {
    title: 'Calibration couleur',
    description: 'Profils ICC personnalisés pour une reproduction fidèle de vos images.',
  },
  {
    title: 'Livraison soignée',
    description: 'Emballage professionnel et livraison assurée partout en France.',
  },
]

export function Labomaton() {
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
      <Helmet>
        <title>Labomaton - Galerie Cheloudiakoff</title>
        <meta name="description" content="Labomaton - Service d'impression photo haut de gamme par la Galerie Cheloudiakoff. Bientôt disponible." />
      </Helmet>

      {/* Hero */}
      <section className="py-20 md:py-28 border-b">
        <div className="container text-center">
          <span className="block text-sm text-muted-foreground mb-4">
            Bientôt disponible
          </span>
          <h1 className="font-serif text-4xl md:text-5xl lg:text-6xl mb-6">
            Labomaton
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
            Le service d'impression photo haut de gamme de la Galerie Cheloudiakoff.
            Donnez vie à vos images avec une qualité muséale.
          </p>

          {/* Waitlist Form */}
          {submitted ? (
            <p role="status" className="font-medium">C'est noté, nous vous préviendrons du lancement.</p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="max-w-md mx-auto">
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
        </div>
      </section>

      {/* Features */}
      <section className="py-16">
        <div className="container">
          <h2 className="font-serif text-2xl md:text-3xl text-center mb-12">
            Ce qui vous attend
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature) => (
              <div key={feature.title}>
                  <h3 className="font-medium mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </div>
            ))}
          </div>
        </div>
      </section>

      {/* Vision */}
      <section className="py-16">
        <div className="container max-w-3xl text-center">
          <h2 className="font-serif text-2xl md:text-3xl mb-6">
            Notre vision
          </h2>
          <p className="text-muted-foreground mb-6">
            Labomaton est né de notre volonté de rendre accessible l'impression
            photo de qualité muséale. En collaboration avec les meilleurs
            laboratoires, nous proposons un service complet allant de la
            préparation de vos fichiers jusqu'à l'encadrement et la livraison.
          </p>
          <p className="text-muted-foreground">
            Que vous soyez photographe professionnel, artiste ou amateur éclairé,
            Labomaton vous accompagne pour donner vie à vos images avec le plus
            grand soin.
          </p>
        </div>
      </section>

    </>
  )
}
