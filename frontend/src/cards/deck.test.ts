import { describe, expect, it } from 'vitest'

import type { ComparisonEntry } from '../api/client'
import { rankLine } from './deck'

const peer = (label: string, minutes: number, me = false): ComparisonEntry => ({
  label,
  me,
  plays: Array(12).fill(0),
  minutes: [minutes, ...Array(11).fill(0)],
})

describe('rankLine', () => {
  it('nennt den Platz nach Minuten', () => {
    expect(
      rankLine([peer('Hörer A', 900), peer('Du', 600, true), peer('Hörer B', 10)], 600).join(''),
    ).toBe('Auf deinem Server bist du Platz 2 von 3. Du hast mehr gehört als 1 andere Person.')
  })

  it('rechnet in Tage am Stück um, wenn du allein auf dem Server bist', () => {
    expect(rankLine([peer('Du', 6493, true)], 6493).join('')).toBe(
      'Das sind rund 4,5 Tage am Stück.',
    )
  })
})

describe('buildDeck', () => {
  it('lässt auf der Genre-Karte den Song der Überleitung weiterlaufen', async () => {
    const { buildDeck } = await import('./deck')
    const { computeStats } = await import('../stats')
    const { repeat, snapshot, song } = await import('../stats/fixture')
    // A ist Platz 1 (kommt im Countdown fest), B gehört zum selben Genre
    const snap = snapshot({
      songs: [
        song('A', { genres: ['Pop'], preview: 'a/a' }),
        song('B', { genres: ['Pop'], preview: 'a/b' }),
        song('C', { genres: ['Rock'], preview: 'a/c' }),
        song('D', { genres: ['Jazz'], preview: 'a/d' }),
      ],
      plays: [
        ...repeat(0, 30, '2026-03-01T10:00:00Z'),
        ...repeat(1, 20, '2026-04-01T10:00:00Z'),
        ...repeat(2, 10, '2026-05-01T10:00:00Z'),
        ...repeat(3, 5, '2026-06-01T10:00:00Z'),
      ],
    })
    const deck = buildDeck(computeStats(snap))
    const intro = deck.find((c) => c.key === 'genresIntro')!
    const genres = deck.find((c) => c.key === 'genres')!
    const first = (genres.props.genres as { tracks: { preview: string }[] }[])[0]
    expect(intro.audio).toMatchObject({ preview: 'a/b' }) // nicht A, das kommt später fest
    expect(genres.audio).toEqual(intro.audio)
    expect(first.tracks.map((x) => x.preview)).toEqual(['a/b', 'a/a'])
  })

  it('lässt kein Genre mit demselben Song anfangen wie ein Genre davor', async () => {
    const { buildDeck } = await import('./deck')
    const { computeStats } = await import('../stats')
    const { repeat, snapshot, song } = await import('../stats/fixture')
    // A gehört zu Pop und Dance, B nur zu Dance
    const snap = snapshot({
      songs: [
        song('A', { genres: ['Pop', 'Dance'], preview: 'a/a' }),
        song('B', { genres: ['Dance'], preview: 'a/b' }),
        song('C', { genres: ['Rock'], preview: 'a/c' }),
      ],
      plays: [
        ...repeat(0, 30, '2026-03-01T10:00:00Z'),
        ...repeat(1, 20, '2026-04-01T10:00:00Z'),
        ...repeat(2, 10, '2026-05-01T10:00:00Z'),
      ],
    })
    const genres = buildDeck(computeStats(snap)).find((c) => c.key === 'genres')!
    const firsts = (genres.props.genres as { tracks: { preview: string }[] }[]).map(
      (g) => g.tracks[0].preview,
    )
    expect(new Set(firsts).size).toBe(firsts.length)
  })
})
