import { describe, expect, it } from 'vitest'

import { at, snapshot, song } from './fixture'
import { genres, normalizeGenre } from './genres'
import { prepare } from './prepare'

describe('normalizeGenre', () => {
  it.each(['Hip-Hop', 'hip hop', 'HipHop', 'Hip_Hop', 'HIP  HOP'])('%s → hiphop', (g) => {
    expect(normalizeGenre(g)).toBe('hiphop')
  })
})

describe('genres', () => {
  const s = snapshot({
    songs: [
      song('a', { genres: ['Hip-Hop', 'Rap'] }),
      song('b', { genres: ['Hip Hop'] }),
      song('c', { genres: ['Rap', 'rap'] }), // doppelt am selben Song
      song('d', { genres: [] }),
    ],
    plays: [
      [0, at('2026-03-01T10:00+01:00')],
      [1, at('2026-03-01T11:00+01:00')],
      [1, at('2026-04-01T11:00+02:00')],
      [2, at('2026-04-01T12:00+02:00')],
      [3, at('2026-04-01T13:00+02:00')],
    ],
  })
  const g = genres(prepare(s))

  it('legt Schreibweisen zusammen und zählt anteilig', () => {
    expect(g.count).toBe(2)
    const [hiphop, rap] = g.list
    expect(hiphop).toMatchObject({ key: 'hiphop', weight: 2.5 })
    expect(rap).toMatchObject({ key: 'rap', weight: 1.5 }) // "Rap" und "rap" am Song c zählen einmal
  })

  it('zeigt die häufigste Schreibweise', () => {
    expect(g.list[0].name).toBe('Hip Hop')
  })

  it('merkt sich Monate und meistgehörte Songs pro Genre', () => {
    expect(g.list[0].byMonth[2]).toBe(1.5)
    expect(g.list[0].songs).toEqual([1, 0])
  })
})
