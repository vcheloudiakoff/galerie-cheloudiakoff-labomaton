import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Quantity({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="inline-flex items-center border rounded-md" role="group" aria-label="Nombre d'impressions">
      <Button type="button" variant="ghost" size="icon" aria-label="Moins" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Minus className="h-4 w-4" />
      </Button>
      <span className="w-8 text-center tabular-nums" aria-live="polite">{value}</span>
      <Button type="button" variant="ghost" size="icon" aria-label="Plus" disabled={value >= 100} onClick={() => onChange(value + 1)}>
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  )
}
