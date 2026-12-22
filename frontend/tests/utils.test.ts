import { describe, expect, it } from 'vitest'
import { eventPeriod, formatDateRange, toLocalInput } from '@/lib/utils'

describe('dates', () => {
  it('formate une période', () => {
    expect(formatDateRange('2026-11-21T10:00:00Z', '2026-12-18T17:00:00Z')).toBe(
      'Du 21 novembre 2026 au 18 décembre 2026'
    )
    expect(formatDateRange('2026-11-21T10:00:00Z', '2026-11-21T17:00:00Z')).toBe('Le 21 novembre 2026')
    expect(formatDateRange('2026-11-21T10:00:00Z')).toBe('À partir du 21 novembre 2026')
  })

  it('classe une exposition en cours comme en cours, pas passée', () => {
    const now = new Date('2026-12-01T12:00:00Z')
    const event = (start_at: string, end_at: string | null) => ({ start_at, end_at })
    expect(eventPeriod(event('2026-11-21T10:00:00Z', '2026-12-18T17:00:00Z'), now)).toBe('current')
    expect(eventPeriod(event('2026-11-21T10:00:00Z', null), now)).toBe('current')
    expect(eventPeriod(event('2026-10-01T10:00:00Z', '2026-10-02T10:00:00Z'), now)).toBe('past')
    expect(eventPeriod(event('2027-01-01T10:00:00Z', null), now)).toBe('upcoming')
  })

  it("ne décale pas l'heure quand on réenregistre un événement", () => {
    for (const iso of ['2026-12-18T17:00:00.000Z', '2026-07-01T08:30:00.000Z']) {
      expect(new Date(toLocalInput(iso)).toISOString()).toBe(iso)
    }
    expect(toLocalInput('2026-12-18T17:00:00Z')).toBe('2026-12-18T18:00')
    expect(toLocalInput(null)).toBe('')
  })
})
