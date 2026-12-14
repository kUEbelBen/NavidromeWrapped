import { describe, expect, it } from 'vitest'

import { album, artist, at, snapshot, song } from '../stats/fixture'
import type { Totals } from '../stats/totals'
import { artistNames, day, minutesLine, num, playlistMosaic, songCover, time } from './format'
import { phase } from './motion'

describe('format', () => {
  it('schreibt Zahlen, Tage und Uhrzeiten auf Deutsch, in der Zeitzone des Schnappschusses', () => {
    expect(num(2423.4)).toBe('2.423')
    const t = at('2026-11-11T22:33Z') // 23:33 bei uns
    expect(day(t, 'Europe/Berlin')).toBe('11. November')
    expect(time(t, 'Europe/Berlin')).toBe('23:33')
  })

  it('nimmt das Cover des Songs, sonst das des Albums', () => {
    const c = 'c/' + 'a'.repeat(32)
    const s = snapshot({
      artists: [artist('RAF Camora'), artist('Bonez MC')],
      albums: [album('X', { cover: c })],
      songs: [song('mit Album', { album: 0, artists: [0, 1] }), song('ohne', { album: null })],
    })
    expect(songCover(s, 0)).toBe(c)
    expect(songCover(s, 1)).toBeNull()
    expect(artistNames(s, 0)).toBe('RAF Camora, Bonez MC')
  })
})

describe('phase', () => {
  it('beginnt erst zur Startzeit und endet bei 1', () => {
    expect(phase(500, 900, 2000)).toBe(0)
    expect(phase(1900, 900, 2000)).toBeGreaterThan(0.5) // schnell los
    expect(phase(5000, 900, 2000)).toBe(1)
  })
})

describe('minutesLine', () => {
  const base = { minutes: 6493, peakDay: { month: 10, day: 26, minutes: 502 } }

  it('rechnet in Tage um und nennt den Spitzentag', () => {
    expect(minutesLine(base as Totals)).toBe(
      'Das sind 4,5 Tage Musik am Stück. Am 26. November waren es allein 502 Minuten.',
    )
  })

  it('nimmt Stunden, solange es weniger als ein Tag ist', () => {
    expect(minutesLine({ minutes: 300, peakDay: null } as Totals)).toBe(
      'Das sind 5 Stunden Musik am Stück.',
    )
  })
})

describe('playlistMosaic', () => {
  const albums = [album('A', { cover: 'c/a' }), album('B', { cover: 'c/b' }), album('C')]
  const snap = snapshot({
    albums,
    songs: [
      song('a1', { album: 0 }),
      song('a2', { album: 0 }),
      song('ohne', { album: 2 }),
      song('b1', { album: 1 }),
    ],
  })

  it('nimmt jedes Album nur einmal und überspringt Songs ohne Bild', () => {
    expect(playlistMosaic(snap, [0, 1, 2, 3], 'Mix').map((c) => c.image)).toEqual([
      'c/a',
      'c/b',
      'c/a',
      'c/b',
    ])
  })

  it('zeigt die Initialen der Playlist, wenn kein Song ein Bild hat', () => {
    expect(playlistMosaic(snap, [2], 'Mein Mix')).toEqual(
      Array(4).fill({ image: null, name: 'Mein Mix' }),
    )
  })
})
