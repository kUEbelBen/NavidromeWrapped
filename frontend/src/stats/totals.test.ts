import { describe, expect, it } from 'vitest'

import { at, snapshot, song } from './fixture'
import { prepare } from './prepare'
import { totals } from './totals'

describe('totals', () => {
  const s = snapshot({
    songs: [song('Lang', { duration: 200 }), song('Kurz', { duration: 100 })],
    plays: [
      [0, at('2026-03-05T20:00+01:00')],
      [0, at('2026-03-05T21:00+01:00')],
      [1, at('2026-03-07T09:00+01:00')],
      [1, at('2026-11-30T23:30+01:00')],
    ],
  })
  const t = totals(prepare(s))

  it('zählt Minuten aus der vollen Songlänge und rundet erst am Ende', () => {
    // 200 + 200 + 100 + 100 = 600 Sekunden
    expect(t.minutes).toBe(10)
    expect(t.minutesByMonth[2]).toBe(8) // 500 s = 8,33 min
    expect(t.minutesByMonth[10]).toBe(2)
  })

  it('zählt Hörtage gesamt und pro Monat', () => {
    expect(t.activeDays).toBe(3)
    expect(t.daysByMonth[2]).toBe(2)
    expect(t.daysByMonth[10]).toBe(1)
  })

  it('findet Spitzentag, Spitzenmonat und Spitzenstunde', () => {
    expect(t.peakDay).toEqual({ month: 2, day: 5, minutes: 7 })
    expect(t.peakMonth).toBe(2)
    expect(t.peakHour).toBe(20) // 20 und 21 Uhr gleich, die frühere gewinnt
  })

  it('kommt mit einem leeren Jahr klar', () => {
    const empty = totals(prepare(snapshot({})))
    expect(empty).toMatchObject({ plays: 0, minutes: 0, peakDay: null, peakMonth: null })
  })
})
