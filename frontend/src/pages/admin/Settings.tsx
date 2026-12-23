import { useState, type FormEvent } from 'react'
import { Helmet } from 'react-helmet-async'
import { adminApi, auth, publicApi } from '@/api/client'
import { useUnsaved } from '@/components/admin/Confirm'
import { SaveBar } from '@/components/admin/Editor'
import { Failed, Field, PageHead, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { notify, notifyError } from '@/components/ui/toaster'
import { useLoad } from '@/hooks/useLoad'
import type { GallerySettings } from '@/lib/gallery'

const groups: { title: string; fields: { key: keyof GallerySettings; label: string; type?: string; required?: boolean; hint?: string }[] }[] = [
  {
    title: 'Horaires',
    fields: [
      { key: 'days', label: 'Jours' },
      { key: 'hours', label: 'Heures' },
      { key: 'appointment', label: 'Précision', hint: 'Par exemple « et sur rendez-vous » ou « fermé en août ».' },
    ],
  },
  {
    title: 'Coordonnées',
    fields: [
      { key: 'street', label: 'Adresse', required: true },
      { key: 'city', label: 'Code postal et ville', required: true },
      { key: 'phone', label: 'Téléphone', type: 'tel' },
      { key: 'email', label: 'Email affiché sur le site', type: 'email', required: true },
      { key: 'instagram', label: 'Instagram', type: 'url' },
      { key: 'facebook', label: 'Facebook', type: 'url' },
    ],
  },
]

function GalleryForm({ initial }: { initial: GallerySettings }) {
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(values) !== JSON.stringify(saved)
  useUnsaved(dirty)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const next = await adminApi.updateGallery(values)
      setValues(next)
      setSaved(next)
      notify('Enregistré')
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <SaveBar busy={busy} dirty={dirty}><h1 className="text-2xl font-semibold tracking-tight">Réglages</h1></SaveBar>
      <div className="max-w-2xl space-y-10">
        {groups.map(({ title, fields }) => (
          <section key={title}>
            <h2 className="text-lg font-semibold mb-4">{title}</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {fields.map(({ key, label, hint, ...input }) => (
                <Field key={key} label={label} hint={hint}>
                  <Input {...input} value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
                </Field>
              ))}
            </div>
          </section>
        ))}
      </div>
    </form>
  )
}

function PasswordForm() {
  const empty = { current: '', next: '', again: '' }
  const [values, setValues] = useState(empty)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (values.next !== values.again) return setError('Les deux nouveaux mots de passe sont différents.')
    if (values.next === values.current) return setError("Le nouveau mot de passe est identique à l'actuel.")
    setError('')
    setBusy(true)
    try {
      await auth.changePassword(values.current, values.next)
      setValues(empty)
      notify('Mot de passe changé')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Une erreur est survenue, réessayez.')
    } finally {
      setBusy(false)
    }
  }
  const field = (key: keyof typeof empty) => ({
    type: 'password', required: true, value: values[key],
    onChange: (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value }),
  })

  return (
    <form onSubmit={submit} className="mt-14 max-w-sm space-y-4">
      <h2 className="text-lg font-semibold">Mot de passe</h2>
      <Field label="Mot de passe actuel"><Input {...field('current')} autoComplete="current-password" /></Field>
      <Field label="Nouveau mot de passe" hint="10 caractères au minimum. Trois ou quatre mots au hasard font très bien l'affaire.">
        <Input {...field('next')} minLength={10} maxLength={200} autoComplete="new-password" />
      </Field>
      <Field label="Nouveau mot de passe, encore une fois"><Input {...field('again')} autoComplete="new-password" /></Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" variant="outline" disabled={busy}>{busy ? 'Changement…' : 'Changer le mot de passe'}</Button>
    </form>
  )
}

export function AdminSettings() {
  const { data, loading, retry } = useLoad(() => publicApi.getGallery())
  return (
    <>
      <Helmet><title>Réglages - Admin</title></Helmet>
      {data ? <GalleryForm initial={data} /> : <><PageHead title="Réglages" />{loading ? <Waiting /> : <Failed onRetry={retry} />}</>}
      <PasswordForm />
    </>
  )
}
