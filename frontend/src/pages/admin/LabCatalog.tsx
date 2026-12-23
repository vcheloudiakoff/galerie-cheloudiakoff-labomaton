import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { Plus, Trash2 } from 'lucide-react'
import { adminApi, publicApi } from '@/api/client'
import { useUnsaved } from '@/components/admin/Confirm'
import { SaveBar } from '@/components/admin/Editor'
import { Failed, PageHead, Select, Tabs, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { notify, notifyError } from '@/components/ui/toaster'
import { cn } from '@/lib/utils'
import { cm, euros, finishLabels, unitPrice, type LabCatalog, type LabFormat, type LabFrame, type LabPaper, type LabSettings } from '@/lib/lab'

/** Nombre affiché dans une autre unité que celle stockée (centimes → euros, mm → cm). */
function Num({ value, factor = 1, onChange, label, unit }: {
  value: number
  factor?: number
  onChange: (value: number) => void
  label: string
  unit?: string
}) {
  return (
    <span className="flex items-center gap-2 text-sm text-muted-foreground">
      <Input
        type="number" min={0} step="any" required aria-label={label} className="w-20 px-2 text-right text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" defaultValue={value / factor}
        onChange={(e) => onChange(factor === 1 ? Number(e.target.value) : Math.round(Number(e.target.value) * factor))}
      />
      {unit && <span className="w-9">{unit}</span>}
    </span>
  )
}

function Section({ title, help, add, onAdd, children }: { title: string; help?: string; add?: string; onAdd?: () => void; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-lg font-semibold">{title}</h2>
      {help && <p className="text-sm text-muted-foreground mt-1">{help}</p>}
      <div className="mt-3 border-t">{children}</div>
      {onAdd && <Button type="button" variant="ghost" size="sm" className="mt-2 -ml-3" onClick={onAdd}><Plus />{add}</Button>}
    </section>
  )
}

const row = 'flex flex-wrap items-center gap-3 border-b py-3'
const newId = () => `p-${Date.now().toString(36)}`

const settingFields: { key: keyof LabSettings; label: string; help: string; unit: string; factor?: number }[] = [
  { key: 'print_fee_cents', label: 'Fixe par tirage', help: "S'ajoute au prix du papier", unit: '€', factor: 100 },
  { key: 'frame_fee_cents', label: 'Fixe par encadrement', help: "S'ajoute au prix du cadre", unit: '€', factor: 100 },
  { key: 'mat_m2_cents', label: 'Prix du passe-partout', help: 'Selon la surface', unit: '€/m²', factor: 100 },
  { key: 'mat_mm', label: 'Largeur du passe-partout', help: 'Marge autour de la photo', unit: 'cm', factor: 10 },
  { key: 'shipping_print_cents', label: 'Livraison sans cadre', help: 'Pour toute la commande', unit: '€', factor: 100 },
  { key: 'shipping_framed_cents', label: 'Livraison avec cadre', help: 'Dès un tirage encadré', unit: '€', factor: 100 },
  { key: 'min_dpi', label: 'Netteté minimale', help: 'Les formats où la photo serait moins nette sont refusés', unit: 'ppp' },
]

export const labTabs = [
  { to: '/admin/labomaton', label: 'Catalogue et prix' },
  { to: '/admin/waitlist', label: "Liste d'attente" },
]

export function AdminLabCatalog() {
  const [catalog, setCatalog] = useState<LabCatalog>()
  const [saved, setSaved] = useState<LabCatalog>()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const dirty = JSON.stringify(catalog) !== JSON.stringify(saved)
  useUnsaved(dirty)

  const load = () => {
    setFailed(false)
    publicApi.getLabCatalog().then((loaded) => {
      setCatalog(loaded)
      setSaved(loaded)
    }).catch(() => setFailed(true))
  }
  useEffect(load, [])

  if (!catalog) return <><PageHead title="Labomaton" tabs={labTabs} />{failed ? <Failed onRetry={load} /> : <Waiting />}</>

  type Lists = { formats: LabFormat; papers: LabPaper; frames: LabFrame }
  const patch = (change: Partial<LabCatalog>) => setCatalog({ ...catalog, ...change })
  const edit = <K extends keyof Lists>(list: K, id: string, change: Partial<Lists[K]>) =>
    patch({ [list]: (catalog[list] as Lists[K][]).map((x) => (x.id === id ? { ...x, ...change } : x)) })
  const remove = (list: keyof Lists, id: string) =>
    patch({ [list]: (catalog[list] as { id: string }[]).filter((x) => x.id !== id) })
  const bin = (list: keyof Lists, id: string, name: string) => (
    <Button type="button" variant="ghost" size="icon" className="ml-auto text-muted-foreground" aria-label={`Retirer ${name}`} onClick={() => remove(list, id)}>
      <Trash2 className="h-4 w-4" />
    </Button>
  )

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      // Les formats sont rangés en portrait, du plus petit au plus grand.
      const formats = catalog.formats
        .map((f) => ({ ...f, width_mm: Math.min(f.width_mm, f.height_mm), height_mm: Math.max(f.width_mm, f.height_mm) }))
        .sort((a, b) => a.width_mm * a.height_mm - b.width_mm * b.height_mm)
      const next = await adminApi.updateLabCatalog({ ...catalog, formats })
      setCatalog(next)
      setSaved(next)
      notify('Enregistré')
    } catch (error) {
      notifyError(error)
    } finally {
      setSaving(false)
    }
  }

  const [paper, frame] = [catalog.papers[0], catalog.frames[0]]
  const example = 'w-16 text-right text-sm tabular-nums'

  return (
    <form onSubmit={save}>
      <Helmet><title>Labomaton - Admin</title></Helmet>
      <SaveBar busy={saving} dirty={dirty}><h1 className="text-2xl font-semibold tracking-tight">Labomaton</h1></SaveBar>
      <div className="-mt-6 mb-6"><Tabs tabs={labTabs} /></div>
      <div className="max-w-3xl">
        <label className="flex items-center justify-between gap-4 rounded-md bg-muted/60 p-4">
          <span>
            <span className="block text-sm font-medium">Ouvert au public</span>
            <span className="block text-sm text-muted-foreground">
              {catalog.open ? 'Les visiteurs peuvent commander.' : "La page affiche « Bientôt disponible » et la liste d'attente."}
            </span>
          </span>
          <Switch checked={catalog.open} onCheckedChange={(open) => patch({ open })} aria-label="Ouvert au public" />
        </label>

        <Section title="Réglages" help="Prix = fixe + papier au m² + cadre au mètre + passe-partout, arrondi à l'euro.">
          {settingFields.map(({ key, label, help, ...field }) => (
            <div key={key} className="flex items-center justify-between gap-4 border-b py-3">
              <span className="text-sm">{label}<span className="block text-muted-foreground">{help}</span></span>
              <Num {...field} label={label} value={catalog.settings[key]} onChange={(value) => patch({ settings: { ...catalog.settings, [key]: value } })} />
            </div>
          ))}
        </Section>

        <Section
          title="Formats" add="Ajouter un format"
          help={paper && `Prix calculés avec ${paper.name}${frame ? `, puis encadré avec ${frame.name}` : ''}.`}
          onAdd={() => patch({ formats: [...catalog.formats, { id: newId(), width_mm: 300, height_mm: 400 }] })}
        >
          {paper && (
            <div className="flex items-center gap-3 border-b py-2 text-xs text-muted-foreground" aria-hidden>
              <span className="flex-1">Taille en cm</span><span className={cn(example, 'text-xs')}>Tirage</span>
              {frame && <span className={cn(example, 'text-xs')}>Encadré</span>}<span className="w-10" />
            </div>
          )}
          {catalog.formats.map((f) => (
            <div key={f.id} className="flex items-center gap-3 border-b py-2">
              <span className="flex flex-1 items-center gap-2 [&_input]:w-16">
                <Num label="Petit côté en cm" factor={10} value={f.width_mm} onChange={(width_mm) => edit('formats', f.id, { width_mm })} />
                ×
                <Num label="Grand côté en cm" factor={10} value={f.height_mm} onChange={(height_mm) => edit('formats', f.id, { height_mm })} />
              </span>
              {paper && <span className={example}>{euros(unitPrice(catalog.settings, f, paper, null, false))}</span>}
              {paper && frame && <span className={example}>{euros(unitPrice(catalog.settings, f, paper, frame, false))}</span>}
              {bin('formats', f.id, `${cm(f.width_mm)} × ${cm(f.height_mm)}`)}
            </div>
          ))}
        </Section>

        <Section title="Papiers" add="Ajouter un papier" onAdd={() => patch({ papers: [...catalog.papers, { id: newId(), name: 'Nouveau papier', description: '', finish: 'mat', price_m2_cents: 6000 }] })}>
          {catalog.papers.map((p) => (
            <div key={p.id} className={row}>
              <Input required aria-label="Nom du papier" className="basis-full sm:basis-0 sm:flex-1 font-medium" value={p.name} onChange={(e) => edit('papers', p.id, { name: e.target.value })} />
              <Select aria-label="Rendu" value={p.finish} onChange={(e) => edit('papers', p.id, { finish: e.target.value as LabPaper['finish'] })}>
                {Object.entries(finishLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
              <Num label="Prix au m²" unit="€/m²" factor={100} value={p.price_m2_cents} onChange={(price_m2_cents) => edit('papers', p.id, { price_m2_cents })} />
              {bin('papers', p.id, p.name)}
              <Input aria-label="Description" placeholder="Description pour les clients" className="basis-full" value={p.description} onChange={(e) => edit('papers', p.id, { description: e.target.value })} />
            </div>
          ))}
        </Section>

        <Section title="Cadres" help="Largeur du profil en mm, prix au mètre." add="Ajouter un cadre" onAdd={() => patch({ frames: [...catalog.frames, { id: newId(), name: 'Nouveau cadre', material: 'wood', color: '#c19a6b', width_mm: 20, price_m_cents: 2400 }] })}>
          {catalog.frames.map((f) => (
            <div key={f.id} className={row}>
              <input type="color" aria-label="Couleur" className="h-10 w-10 shrink-0 cursor-pointer rounded border bg-background p-1" value={f.color} onChange={(e) => edit('frames', f.id, { color: e.target.value })} />
              <Input required aria-label="Nom du cadre" className="flex-1 min-w-[12rem] font-medium" value={f.name} onChange={(e) => edit('frames', f.id, { name: e.target.value })} />
              <Select aria-label="Matière" value={f.material} onChange={(e) => edit('frames', f.id, { material: e.target.value as LabFrame['material'] })}>
                <option value="wood">Bois</option>
                <option value="metal">Aluminium</option>
              </Select>
              <Num label="Largeur du profil" unit="mm" value={f.width_mm} onChange={(width_mm) => edit('frames', f.id, { width_mm })} />
              <Num label="Prix au mètre" unit="€/m" factor={100} value={f.price_m_cents} onChange={(price_m_cents) => edit('frames', f.id, { price_m_cents })} />
              {bin('frames', f.id, f.name)}
            </div>
          ))}
        </Section>
      </div>
    </form>
  )
}
