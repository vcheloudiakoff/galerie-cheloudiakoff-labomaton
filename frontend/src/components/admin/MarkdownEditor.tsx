import { useId, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Bold, Heading2, Italic, Link, List } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

const tools = [
  { label: 'Sous-titre', icon: Heading2, line: '## ' },
  { label: 'Gras', icon: Bold, before: '**', after: '**' },
  { label: 'Italique', icon: Italic, before: '*', after: '*' },
  { label: 'Lien', icon: Link, before: '[', after: '](https://)' },
  { label: 'Liste', icon: List, line: '- ' },
]

/** Texte mis en forme avec des boutons ; enregistré en Markdown. */
export function MarkdownEditor({ label, value, onChange, rows = 10 }: {
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
}) {
  const id = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)

  const apply = ({ line, before = '', after = '' }: (typeof tools)[number]) => {
    const { selectionStart: from, selectionEnd: to } = area.current!
    let next: string
    let selection: [number, number]
    if (line) {
      const start = value.lastIndexOf('\n', from - 1) + 1
      const block = value.slice(start, to).split('\n').map((text) => line + text).join('\n')
      next = value.slice(0, start) + block + value.slice(to)
      selection = [start + block.length, start + block.length]
    } else {
      const text = value.slice(from, to) || 'texte'
      next = value.slice(0, from) + before + text + after + value.slice(to)
      selection = [from + before.length, from + before.length + text.length]
    }
    onChange(next)
    requestAnimationFrame(() => {
      area.current?.focus()
      area.current?.setSelectionRange(...selection)
    })
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-1.5">{label}</label>
      <div className="rounded-md border border-input focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
        <div className="flex items-center border-b px-1 py-1">
          {tools.map((tool) => (
            <button
              key={tool.label} type="button" title={tool.label} aria-label={tool.label} disabled={preview} onClick={() => apply(tool)}
              className="flex h-9 w-9 items-center justify-center rounded hover:bg-accent disabled:opacity-30"
            >
              <tool.icon className="h-4 w-4" />
            </button>
          ))}
          <button
            type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}
            className={cn('ml-auto h-9 rounded px-3 text-sm hover:bg-accent', preview && 'bg-accent font-medium')}
          >
            Aperçu
          </button>
        </div>
        {preview ? (
          <div className="prose p-4" style={{ minHeight: `${rows * 1.5 + 1}rem` }}>
            <ReactMarkdown>{value || '*Aucun texte*'}</ReactMarkdown>
          </div>
        ) : (
          <Textarea
            id={id} ref={area} rows={rows} value={value} onChange={(e) => onChange(e.target.value)}
            className="border-0 leading-6 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        )}
      </div>
    </div>
  )
}
