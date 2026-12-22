import { useEffect, useState, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { Plus, Trash2 } from 'lucide-react'
import { adminApi, publicApi } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { notify, notifyError } from '@/components/ui/toaster'
import { cm, euros, finishLabels, unitPrice, type LabCatalog, type LabFormat, type LabFrame, type LabPaper, type LabSettings } from '@/lib/lab'

/** Nombre affiché dans une autre unité que celle stockée (centimes → euros, mm → cm). */
function Num({ value, factor = 1, onChange, label, unit }: {
  value: number
  factor?: number
  onChange: (value: number) => void
  label: string
  unit: string
}) {
  return (
    <label className="block text-sm">
      <span className="block text-muted-foreground mb-1">{label}</span>
      <span className="flex items-center gap-2">
        <Input
          type="number" min={0} step="any" className="w-24" defaultValue={value / factor}
          onChange={(e) => onChange(factor === 1 ? Number(e.target.value) : Math.round(Number(e.target.value) * factor))}
        />
        {unit}
      </span>
    </label>
  )
}

function Section({ title, help, onAdd, children }: { title: string; help?: string; onAdd?: () => void; children: ReactNode }) {
  return (
    <section className="border-t pt-6 mt-8">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {help && <p className="text-sm text-muted-foreground">{help}</p>}
        </div>
        {onAdd && <Button type="button" variant="outline" size="sm" onClick={onAdd}><Plus className="h-4 w-4 mr-1" />Ajouter</Button>}
      </div>
      {children}
    </section>
  )
}

const row = 'flex flex-wrap items-end gap-4 border rounded-md p-4'
const select = 'h-10 rounded-md border border-input bg-background px-3 text-sm'
const newId = () => `p-${Date.now().toString(36)}`

const settingFields: { key: keyof LabSettings; label: string; unit: string; factor?: number }[] = [
  { key: 'print_fee_cents', label: 'Fixe par tirage', unit: '€', factor: 100 },
  { key: 'frame_fee_cents', label: 'Fixe par encadrement', unit: '€', factor: 100 },
  { key: 'mat_mm', label: 'Marge du passe-partout', unit: 'cm', factor: 10 },
  { key: 'mat_m2_cents', label: 'Passe-partout', unit: '€/m²', factor: 100 },
  { key: 'shipping_print_cents', label: 'Livraison sans cadre', unit: '€', factor: 100 },
  { key: 'shipping_framed_cents', label: 'Livraison avec cadre', unit: '€', factor: 100 },
  { key: 'min_dpi', label: 'Définition minimale', unit: 'ppp' },
]

export function AdminLabCatalog() {
  const [catalog, setCatalog] = useState<LabCatalog>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    publicApi.getLabCatalog().then(setCatalog).catch(notifyError)
  }, [])

  if (!catalog) return <p className="text-muted-foreground" role="status">Chargement…</p>

  type Lists = { formats: LabFormat; papers: LabPaper; frames: LabFrame }
  const patch = (change: Partial<LabCatalog>) => setCatalog({ ...catalog, ...change })
  const edit = <K extends keyof Lists>(list: K, id: string, change: Partial<Lists[K]>) =>
    patch({ [list]: (catalog[list] as Lists[K][]).map((x) => (x.id === id ? { ...x, ...change } : x)) })
  const remove = (list: keyof Lists, id: string) =>
    patch({ [list]: (catalog[list] as { id: string }[]).filter((x) => x.id !== id) })
  const bin = (list: keyof Lists, id: string, name: string) => (
    <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label={`Retirer ${name}`} onClick={() => remove(list, id)}>
      <Trash2 className="h-4 w-4" />
    </Button>
  )

  const save = async (next = catalog) => {
    setSaving(true)
    try {
      // Les formats sont rangés en portrait, du plus petit au plus grand.
      const formats = next.formats
        .map((f) => ({ ...f, width_mm: Math.min(f.width_mm, f.height_mm), height_mm: Math.max(f.width_mm, f.height_mm) }))
        .sort((a, b) => a.width_mm * a.height_mm - b.width_mm * b.height_mm)
      setCatalog(await adminApi.updateLabCatalog({ ...next, formats }))
      notify('Enregistré')
    } catch (error) {
      notifyError(error)
    } finally {
      setSaving(false)
    }
  }

  const [paper, frame] = [catalog.papers[0], catalog.frames[0]]

  return (
    <>
      <Helmet><title>Labomaton - Admin</title></Helmet>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl font-semibold">Labomaton</h1>
        <Button onClick={() => save()} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </div>

      <label className="flex items-center justify-between gap-4 border rounded-md p-4">
        <span>
          <span className="font-medium">Ouvert au public</span>
          <span className="block text-sm text-muted-foreground">
            Fermé, la page Labomaton affiche « Bientôt disponible » et la liste d'attente.
          </span>
        </span>
        <Switch checked={catalog.open} onCheckedChange={(open) => patch({ open })} aria-label="Ouvert au public" />
      </label>

      <Section title="Tarifs et réglages" help="Prix = fixe + papier au m² + cadre au mètre + passe-partout, arrondi à l'euro.">
        <div className={row}>
          {settingFields.map(({ key, ...field }) => (
            <Num key={key} {...field} value={catalog.settings[key]} onChange={(value) => patch({ settings: { ...catalog.settings, [key]: value } })} />
          ))}
        </div>
      </Section>

      <Section
        title="Formats"
        help={paper && `Exemples de prix avec ${paper.name}${frame ? `, seul puis avec ${frame.name}` : ''}.`}
        onAdd={() => patch({ formats: [...catalog.formats, { id: newId(), width_mm: 300, height_mm: 400 }] })}
      >
        <div className="grid md:grid-cols-2 gap-2">
          {catalog.formats.map((f) => (
            <div key={f.id} className={row}>
              <Num label="Petit côté" unit="cm" factor={10} value={f.width_mm} onChange={(width_mm) => edit('formats', f.id, { width_mm })} />
              <Num label="Grand côté" unit="cm" factor={10} value={f.height_mm} onChange={(height_mm) => edit('formats', f.id, { height_mm })} />
              {paper && (
                <span className="text-sm text-muted-foreground tabular-nums pb-2">
                  {euros(unitPrice(catalog.settings, f, paper, null, false))}
                  {frame && <><br />{euros(unitPrice(catalog.settings, f, paper, frame, false))}</>}
                </span>
              )}
              {bin('formats', f.id, `${cm(f.width_mm)} × ${cm(f.height_mm)}`)}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Papiers" onAdd={() => patch({ papers: [...catalog.papers, { id: newId(), name: 'Nouveau papier', description: '', finish: 'mat', price_m2_cents: 6000 }] })}>
        <div className="space-y-2">
          {catalog.papers.map((p) => (
            <div key={p.id} className={row}>
              <Input aria-label="Nom du papier" className="flex-1 min-w-[14rem]" value={p.name} onChange={(e) => edit('papers', p.id, { name: e.target.value })} />
              <select aria-label="Rendu" className={select} value={p.finish} onChange={(e) => edit('papers', p.id, { finish: e.target.value as LabPaper['finish'] })}>
                {Object.entries(finishLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Num label="Prix" unit="€/m²" factor={100} value={p.price_m2_cents} onChange={(price_m2_cents) => edit('papers', p.id, { price_m2_cents })} />
              {bin('papers', p.id, p.name)}
              <Input aria-label="Description" placeholder="Description" className="basis-full" value={p.description} onChange={(e) => edit('papers', p.id, { description: e.target.value })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Cadres" onAdd={() => patch({ frames: [...catalog.frames, { id: newId(), name: 'Nouveau cadre', material: 'wood', color: '#c19a6b', width_mm: 20, price_m_cents: 2400 }] })}>
        <div className="space-y-2">
          {catalog.frames.map((f) => (
            <div key={f.id} className={row}>
              <input type="color" aria-label="Couleur" className="h-10 w-12 rounded border p-1" value={f.color} onChange={(e) => edit('frames', f.id, { color: e.target.value })} />
              <Input aria-label="Nom du cadre" className="flex-1 min-w-[14rem]" value={f.name} onChange={(e) => edit('frames', f.id, { name: e.target.value })} />
              <select aria-label="Matière" className={select} value={f.material} onChange={(e) => edit('frames', f.id, { material: e.target.value as LabFrame['material'] })}>
                <option value="wood">Bois</option>
                <option value="metal">Aluminium</option>
              </select>
              <Num label="Largeur du profil" unit="mm" value={f.width_mm} onChange={(width_mm) => edit('frames', f.id, { width_mm })} />
              <Num label="Prix" unit="€/m" factor={100} value={f.price_m_cents} onChange={(price_m_cents) => edit('frames', f.id, { price_m_cents })} />
              {bin('frames', f.id, f.name)}
            </div>
          ))}
        </div>
      </Section>
    </>
  )
}
