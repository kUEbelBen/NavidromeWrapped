import { describe, expect, it } from 'vitest'

import { album, artist, at, repeat, snapshot, song } from './fixture'
import { prepare } from './prepare'
import { tops } from './top'

describe('Top-Songs', () => {
  it('sortiert nach Wiedergaben und merkt sich Tage, Wochen und Spitzentag', () => {
    const s = snapshot({
      songs: [song('Selten'), song('Oft')],
      plays: [
        [0, at('2026-01-01T12:00+01:00')],
        ...repeat(1, 5, '2026-02-02T10:00+01:00'), // 5 am selben Tag
        [1, at('2026-02-09T10:00+01:00')], // eine Woche später
        [1, at('2026-02-16T10:00+01:00')], // noch eine Woche später
      ],
    })
    const [first, second] = tops(prepare(s)).songs
    expect(first.song.title).toBe('Oft')
    expect(first).toMatchObject({ plays: 7, days: 3, bestDay: 5, bestWeekStreak: 3, firstMonth: 1 })
    expect(second.song.title).toBe('Selten')
  })
})

describe('Top-Künstler', () => {
  it('teilt eine Wiedergabe unter mehreren Künstlern auf', () => {
    const s = snapshot({
      artists: [artist('A'), artist('B')],
      songs: [song('Solo', { artists: [0] }), song('Feature', { artists: [0, 1] })],
      plays: [
        [0, at('2026-03-01T12:00+01:00')],
        [1, at('2026-03-01T13:00+01:00')],
      ],
    })
    const [a, b] = tops(prepare(s)).artists
    expect(a).toMatchObject({ weight: 1.5, songs: 2, topSong: 0 })
    expect(b).toMatchObject({ weight: 0.5, songs: 1 })
  })

  it('zählt, wie oft der Lieblingskünstler des Monats wechselt', () => {
    const s = snapshot({
      artists: [artist('A'), artist('B')],
      songs: [song('a', { artists: [0] }), song('b', { artists: [1] })],
      plays: [
        [0, at('2026-01-10T12:00+01:00')],
        [1, at('2026-02-10T12:00+01:00')],
        [1, at('2026-04-10T12:00+02:00')], // März leer: zählt nicht als Wechsel
        [0, at('2026-05-10T12:00+02:00')],
      ],
    })
    const t = tops(prepare(s))
    expect(t.artistOfMonth.slice(0, 5)).toEqual([0, 1, null, 1, 0])
    expect(t.artistChanges).toBe(2)
  })
})

describe('Top-Alben', () => {
  // Hilfsfunktion: Album mit `count` Songs, von denen `heard` je `n`-mal laufen
  function albumYear(extra: Parameters<typeof album>[1], heard: number, n = 1) {
    const songs = Array.from({ length: heard }, (_, i) => song(`S${i}`, { album: 0 }))
    const plays = songs.flatMap((_, i) =>
      repeat(i, n, `2026-03-${String(i + 1).padStart(2, '0')}T10:00+01:00`),
    )
    return tops(prepare(snapshot({ songs, plays, albums: [album('X', extra)] }))).albums
  }

  it('nimmt ein Album, von dem 70 % der Songs gehört wurden', () => {
    expect(albumYear({ songCount: 10 }, 7)).toHaveLength(1)
    expect(albumYear({ songCount: 10 }, 6)).toHaveLength(0)
  })

  it('nimmt ein großes Album ab 15 gehörten Songs', () => {
    expect(albumYear({ songCount: 30 }, 15)).toHaveLength(1)
  })

  it('braucht mindestens 4 verschiedene Songs (keine "Alben" mit einem Song)', () => {
    expect(albumYear({ songCount: 1 }, 1)).toHaveLength(0)
    expect(albumYear({ songCount: 4 }, 4)).toHaveLength(1)
  })

  it('lässt Singles, EPs und Compilations weg', () => {
    for (const releaseType of ['single', 'ep', 'compilation']) {
      expect(albumYear({ songCount: 4, releaseType }, 4)).toHaveLength(0)
    }
  })

  it('zählt pro Song höchstens 20 Wiedergaben zur Punktzahl', () => {
    const [a] = albumYear({ songCount: 4 }, 4, 25)
    expect(a.plays).toBe(100)
    expect(a.score).toBe(80)
  })
})

describe('Top-Playlists', () => {
  it('zählt die Wiedergaben ihrer Songs und lässt ungehörte Playlists weg', () => {
    const s = snapshot({
      songs: [song('a'), song('b')],
      plays: [...repeat(0, 3, '2026-03-01T10:00+01:00'), [1, at('2026-04-01T10:00+02:00')]],
      playlists: [
        { id: 'p1', name: 'Leer', cover: null, songCount: 5, songs: [] },
        { id: 'p2', name: 'Mix', cover: null, songCount: 5, songs: [1, 0] },
      ],
    })
    const [mix, ...rest] = tops(prepare(s)).playlists
    expect(rest).toHaveLength(0)
    expect(mix).toMatchObject({ plays: 4, songs: [0, 1] })
    expect(mix.byMonth[2]).toBe(3)
  })
})
