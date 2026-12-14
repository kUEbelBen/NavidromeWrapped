/**
 * Kleine erfundene Schnappschüsse für die Tests. Nur so viel angeben, wie
 * ein Test braucht, der Rest bekommt sinnvolle Standardwerte.
 */
import type { Album, Artist, Snapshot, Song } from '../api/client'

/** Zeitpunkt mit Zeitzone, z. B. at('2026-03-05T20:00+01:00') → Unix-Sekunden. */
export const at = (iso: string): number => Date.parse(iso) / 1000

export const song = (title: string, extra: Partial<Song> = {}): Song => ({
  id: title,
  title,
  artists: [0],
  album: null,
  year: 2020,
  duration: 180,
  genres: [],
  cover: null,
  preview: null,
  ...extra,
})

export const album = (name: string, extra: Partial<Album> = {}): Album => ({
  id: name,
  name,
  artists: [0],
  year: 2020,
  songCount: 10,
  releaseType: 'album',
  cover: null,
  ...extra,
})

export const artist = (name: string): Artist => ({ id: name, name, image: null })

export function snapshot(extra: {
  songs?: Song[]
  plays?: [number, number][]
  albums?: Album[]
  artists?: Artist[]
  playlists?: Snapshot['playlists']
  year?: number
}): Snapshot {
  return {
    version: 1,
    userId: 'u-ben',
    user: 'Ben',
    year: extra.year ?? 2026,
    final: true,
    createdAt: '2027-01-01T03:00:00Z',
    timezone: 'Europe/Berlin',
    music: { songs: extra.songs ?? [], plays: extra.plays ?? [] },
    audiobooks: { songs: [], plays: [] },
    albums: extra.albums ?? [],
    artists: extra.artists ?? [artist('Künstler A')],
    playlists: extra.playlists ?? [],
  }
}

/** n Wiedergaben eines Songs, jeweils eine Stunde auseinander. */
export function repeat(songIndex: number, n: number, start: string): [number, number][] {
  return Array.from({ length: n }, (_, i) => [songIndex, at(start) + i * 3600])
}
