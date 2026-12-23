import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { publicApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Page, Seo } from '@/components/public/ui'
import { useGallery } from '@/lib/gallery'

const contactSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  email: z.string().email('Email invalide'),
  message: z.string().min(10, 'Le message doit contenir au moins 10 caractères'),
})

type ContactForm = z.infer<typeof contactSchema>

export function Contact() {
  const gallery = useGallery()
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactForm>({
    resolver: zodResolver(contactSchema),
  })

  const onSubmit = async (data: ContactForm) => {
    try {
      setError(null)
      await publicApi.sendContact(data)
      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue')
    }
  }

  return (
    <>
      <Seo title="Contact" description="Adresse, horaires et contact de la Galerie Cheloudiakoff à Belfort." />
      <Page title="Contact">
        <div className="grid md:grid-cols-2 gap-12 md:gap-20">
          <div className="space-y-8">
            <address className="not-italic">
              <h2 className="text-sm text-muted-foreground mb-1">Adresse</h2>
              {gallery.street}<br />
              {gallery.city}<br />
              <a href={gallery.mapUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4 hover:no-underline">
                Voir sur la carte
              </a>
            </address>
            <div>
              <h2 className="text-sm text-muted-foreground mb-1">Ouverture</h2>
              {gallery.opening.map((line) => <span key={line} className="block">{line}</span>)}
            </div>
            <div>
              <h2 className="text-sm text-muted-foreground mb-1">Téléphone et email</h2>
              {gallery.phone && <><a href={gallery.phoneHref} className="hover:underline">{gallery.phone}</a><br /></>}
              <a href={`mailto:${gallery.email}`} className="hover:underline">{gallery.email}</a>
            </div>
          </div>
          <div>
          {submitted ? (
            <div role="status">
              <h2 className="font-serif text-2xl mb-2">Message envoyé</h2>
              <p className="text-muted-foreground">Merci, nous vous répondrons dans les plus brefs délais.</p>
            </div>
          ) : (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nom</Label>
                    <Input
                      id="name"
                      {...register('name')}
                    />
                    {errors.name && (
                      <p className="text-sm text-destructive">{errors.name.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      {...register('email')}
                      placeholder="votre@email.com"
                    />
                    {errors.email && (
                      <p className="text-sm text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea
                      id="message"
                      {...register('message')}
                      rows={6}
                    />
                    {errors.message && (
                      <p className="text-sm text-destructive">{errors.message.message}</p>
                    )}
                  </div>

                  {error && (
                    <p className="text-sm text-destructive">{error}</p>
                  )}

                  <Button type="submit" disabled={isSubmitting} className="w-full">
                    {isSubmitting ? 'Envoi…' : 'Envoyer'}
                  </Button>
                </form>
          )}
          </div>
        </div>
      </Page>
    </>
  )
}
