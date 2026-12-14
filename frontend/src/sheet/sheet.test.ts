import { describe, expect, it } from 'vitest'

import { monthBars } from './sheet'

describe('monthBars', () => {
  it('setzt den größten Monat auf volle Höhe und markiert ihn', () => {
    const bars = monthBars([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 100])
    // Höhe in Pixeln wie im Prototyp: 8 + Anteil · 70
    expect(bars[11]).toMatchObject({ height: 78, peak: true, empty: false })
    expect(bars[10]).toMatchObject({ height: 43, peak: false })
    expect(bars[0].empty).toBe(true)
  })

  it('kommt mit einem leeren Jahr zurecht', () => {
    const bars = monthBars(Array(12).fill(0))
    expect(bars.every((b) => b.empty && !b.peak && b.height === 0)).toBe(true)
  })
})
