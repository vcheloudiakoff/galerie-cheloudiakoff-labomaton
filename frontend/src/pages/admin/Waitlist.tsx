import { Download } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Failed, Nothing, PageHead, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { notifyError } from '@/components/ui/toaster'
import { useLoad } from '@/hooks/useLoad'
import { formatDate } from '@/lib/utils'
import { labTabs } from './LabCatalog'

export function AdminWaitlist() {
  const { data: entries, loading, retry } = useLoad(() => adminApi.listWaitlist())

  const handleExport = async () => {
    try {
      const url = URL.createObjectURL(await adminApi.exportWaitlist())
      const link = document.createElement('a')
      link.href = url
      link.download = 'liste-attente-labomaton.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <>
      <PageHead title="Labomaton" tabs={labTabs}>
        {!!entries?.length && <Button variant="outline" onClick={handleExport}><Download />Exporter</Button>}
      </PageHead>
      {loading ? <Waiting /> : !entries ? <Failed onRetry={retry} /> : !entries.length ? (
        <Nothing>Aucune inscription. Les visiteurs peuvent s'inscrire quand Labomaton est fermé.</Nothing>
      ) : (
        <ul className="max-w-3xl divide-y border-y text-sm">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 py-3">
              <a href={`mailto:${entry.email}`} className="break-all hover:underline underline-offset-4">{entry.email}</a>
              <span className="text-muted-foreground">{formatDate(entry.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
