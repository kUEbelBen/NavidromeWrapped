import { describe, expect, it } from 'vitest'

import { artist, at, repeat, snapshot, song } from './fixture'
import { computeStats } from './index'

describe('neu entdeckte Künstler', () => {
  const s = snapshot({
    artists: [artist('Alt'), artist('Neu')],
    songs: [song('a', { artists: [0] }), song('b', { artists: [1] })],
    plays: [
      [0, at('2026-01-05T10:00+01:00')],
      [1, at('2026-03-05T10:00+01:00')],
    ],
  })

  it('gibt es nur mit einem Schnappschuss des Vorjahres', () => {
    expect(computeStats(s).discovery).toBeNull()
  })

  it('vergleicht über Navidromes Künstler-IDs', () => {
    const previous = snapshot({ year: 2025, artists: [artist('Alt')] })
    expect(computeStats(s, previous).discovery).toEqual({
      newArtists: 1,
      byMonth: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    })
  })
})

describe('Sound-Status', () => {
  it('gewinnt, wer am deutlichsten über seiner Schwelle liegt', () => {
    // Ein Künstler, ein Song, 30-mal. Feste Beziehung: 100 % bei Schwelle 15 %,
    // also 6,7-fach. Wiederholungstäter: 30 bei Schwelle 6, also nur 5-fach.
    const s = snapshot({ songs: [song('a')], plays: repeat(0, 30, '2026-03-01T00:00+01:00') })
    const status = computeStats(s).status
    expect(status.best).toBe('faithful')
    expect(status.list.find((x) => x.key === 'repeat')!.value).toBe(30)
  })

  it('ist "Langzeitbeziehung", wenn keine Schwelle erreicht ist', () => {
    // 10 Künstler mit je 4 Songs, jeder Song 5-mal: 10 % Top-Anteil (< 15 %),
    // 5 pro Song (< 6), 5 Künstler pro 100 Wiedergaben (< 8), kein Monatswechsel
    const artists = Array.from({ length: 10 }, (_, i) => artist(`K${i}`))
    const songs = artists.flatMap((_, a) =>
      Array.from({ length: 4 }, (_, k) => song(`${a}-${k}`, { artists: [a] })),
    )
    const plays = songs.flatMap((_, i) => repeat(i, 5, '2026-03-01T00:00+01:00'))
    expect(computeStats(snapshot({ artists, songs, plays })).status.best).toBe('longTerm')
  })
})

describe('Fakten zu den Top-3-Songs', () => {
  it('nennt für Platz 1 den Monat und benutzt keine Art von Fakt doppelt', () => {
    const s = snapshot({
      songs: [song('Eins'), song('Zwei'), song('Drei')],
      plays: [
        ...repeat(0, 10, '2026-02-01T08:00+01:00'),
        ...repeat(1, 6, '2026-03-01T08:00+01:00'),
        ...repeat(2, 5, '2026-03-02T08:00+01:00'),
      ],
    })
    const facts = computeStats(s).facts
    expect(facts[0]).toEqual({ kind: 'first', month: 1, plays: 10 })
    // Platz 2 und 3 liefen je an einem Tag: "an den meisten Tagen" bekommt
    // nur Platz 2, Platz 3 bekommt den nächsten passenden Fakt.
    expect(facts[1]).toEqual({ kind: 'mostDays', days: 1 })
    expect(facts[2]).toEqual({ kind: 'oneDay', plays: 5 })
  })
})
