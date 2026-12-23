import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ChevronLeft, Inbox, Reply } from 'lucide-react'
import { adminApi } from '@/api/client'
import { Failed, Nothing, PageHead, Segments, Split, splitRow, Waiting } from '@/components/admin/ui'
import { Button } from '@/components/ui/button'
import { notifyError } from '@/components/ui/toaster'
import { refreshBadges } from '@/hooks/useBadges'
import { cn, formatDate } from '@/lib/utils'
import type { ContactMessage } from '@/types'

export function AdminMessages() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [messages, setMessages] = useState<ContactMessage[]>()
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState<'inbox' | 'archived'>()

  const load = () => {
    setFailed(false)
    adminApi.listMessages().then(setMessages).catch(() => setFailed(true))
  }
  useEffect(load, [])

  const setStatus = useCallback(async (id: string, status: ContactMessage['status']) => {
    try {
      const updated = await adminApi.updateMessageStatus(id, status)
      setMessages((list) => list?.map((m) => (m.id === id ? { ...m, ...updated } : m)))
      refreshBadges()
      return true
    } catch (error) {
      notifyError(error)
      return false
    }
  }, [])

  const selected = messages?.find((m) => m.id === id)
  const unread = selected?.status === 'new' ? selected.id : undefined
  useEffect(() => {
    if (unread) setStatus(unread, 'read')
  }, [unread, setStatus])

  const shownView = view ?? (selected?.status === 'archived' ? 'archived' : 'inbox')
  const shown = messages?.filter((m) => (m.status === 'archived') === (shownView === 'archived')) ?? []

  return (
    <>
      <PageHead title="Messages" />
      {failed ? <Failed onRetry={load} /> : !messages ? <Waiting /> : !messages.length ? <Nothing>Aucun message pour le moment.</Nothing> : (
        <Split
          list={
            <>
              <Segments
                label="Afficher" value={shownView} onChange={setView}
                options={[{ value: 'inbox', label: 'Reçus' }, { value: 'archived', label: 'Archivés' }]}
              />
              {!shown.length && <Nothing>Aucun message ici.</Nothing>}
              <ul className="mt-3 -mx-3 space-y-0.5">
                {shown.map((message) => (
                  <li key={message.id}>
                    <Link to={`/admin/messages/${message.id}`} aria-current={message.id === id || undefined} className={splitRow(message.id === id)}>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={cn('truncate', message.status === 'new' && 'font-semibold')}>{message.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{formatDate(message.created_at, { day: 'numeric', month: 'short', year: undefined })}</span>
                      </span>
                      <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span className="truncate">{message.message}</span>
                        {message.status === 'new' && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-foreground" aria-label="Non lu" />}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          }
          detail={selected && (
            <section aria-label={`Message de ${selected.name}`}>
              <Link to="/admin/messages" className="lg:hidden inline-flex items-center gap-1 text-sm text-muted-foreground mb-4">
                <ChevronLeft className="h-4 w-4" />Messages
              </Link>
              <h2 className="text-xl font-semibold">{selected.name}</h2>
              <p className="text-sm text-muted-foreground">{selected.email}, {formatDate(selected.created_at)}</p>
              <p className="my-6 max-w-prose whitespace-pre-wrap leading-relaxed">{selected.message}</p>
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button asChild><a href={`mailto:${selected.email}`}><Reply />Répondre</a></Button>
                {selected.status === 'archived' ? (
                  <Button variant="outline" onClick={() => setStatus(selected.id, 'read')}><Inbox />Remettre dans les reçus</Button>
                ) : (
                  <Button variant="outline" onClick={async () => (await setStatus(selected.id, 'archived')) && navigate('/admin/messages')}><Archive />Archiver</Button>
                )}
              </div>
            </section>
          )}
        />
      )}
    </>
  )
}
