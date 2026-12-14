import { describe, expect, it } from 'vitest'

import { musicAge } from './age'
import { repeat, snapshot, song } from './fixture'
import { prepare } from './prepare'
import { tops } from './top'

function ageOf(years: (number | null)[], playsEach: number[], year = 2026) {
  const songs = years.map((y, i) => song(`S${i}`, { year: y }))
  const plays = songs.flatMap((_, i) => repeat(i, playsEach[i], '2026-05-01T10:00+02:00'))
  return musicAge(tops(prepare(snapshot({ songs, plays, year }))).songs, year)
}

describe('musicAge', () => {
  it('nimmt den Median der Erscheinungsjahre, gewichtet nach Wiedergaben', () => {
    const a = ageOf([1990, 2000, 2010, 2020, 2024], [1, 1, 1, 1, 10])!
    expect(a.medianYear).toBe(2024)
    expect(a.age).toBe(20) // 2026 − 2024 + 18
    expect(a.oldest.song.year).toBe(1990)
    expect(a.newest.song.year).toBe(2024)
  })

  it('verteilt die Wiedergaben auf Jahrzehnte', () => {
    const a = ageOf([1995, 1999, 2001, 2003, 2020], [1, 1, 1, 1, 4])!
    expect(a.decades).toEqual([
      { decade: 1990, share: 0.25 },
      { decade: 2000, share: 0.25 },
      { decade: 2020, share: 0.5 },
    ])
  })

  it('ergibt 18 für Musik aus dem Wrapped-Jahr selbst', () => {
    expect(ageOf([2026, 2026, 2026, 2026, 2026], [1, 1, 1, 1, 1])!.age).toBe(18)
  })

  it('ist nach oben offen', () => {
    expect(ageOf([1970, 1970, 1970, 1971, 1972], [1, 1, 1, 1, 1])!.age).toBe(74)
  })

  it('braucht mindestens 5 Songs mit bekanntem Jahr', () => {
    expect(ageOf([2000, 2001, 2002, 2003, null], [1, 1, 1, 1, 1])).toBeNull()
  })

  it('ignoriert unmögliche Jahre', () => {
    // Jahr 0 (unbekannt) und 2030 (nach dem Wrapped-Jahr) fallen heraus
    const a = ageOf([0, 2000, 2001, 2002, 2003, 2004, 2030], [9, 1, 1, 1, 1, 1, 9])!
    expect(a.oldest.song.year).toBe(2000)
    expect(a.newest.song.year).toBe(2004)
  })
})
