/** Genres zusammenlegen und zählen. */
import { months, type Prepared } from './prepare'

/** "Hip-Hop", "hip hop" und "HipHop" werden alle zu "hiphop" (wie im Backend). */
export function normalizeGenre(genre: string): string {
  return genre.replace(/[\s\-_]+/g, '').toLowerCase()
}

export interface GenreStat {
  key: string // zusammengelegt, z. B. "hiphop"
  name: string // die häufigste Schreibweise, z. B. "Hip-Hop"
  weight: number // anteilige Wiedergaben
  byMonth: number[] // anteilige Wiedergaben pro Monat
  songs: number[] // Songs dieses Genres, meistgehörte zuerst
}

export interface Genres {
  list: GenreStat[] // größtes Gewicht zuerst
  count: number // alle verschiedenen Genres
}

export function genres({ songs, plays }: Prepared): Genres {
  const acc = new Map<
    string,
    { stat: GenreStat; spellings: Map<string, number>; songPlays: Map<number, number> }
  >()
  for (const play of plays) {
    const raw = songs[play.song].genres
    // Gleiches Genre in zwei Schreibweisen am selben Song nur einmal zählen
    const keys = new Map<string, string>()
    for (const g of raw) if (g.trim()) keys.set(normalizeGenre(g), g.trim())
    const share = 1 / keys.size
    for (const [key, spelling] of keys) {
      let a = acc.get(key)
      if (!a) {
        a = {
          stat: { key, name: spelling, weight: 0, byMonth: months(), songs: [] },
          spellings: new Map(),
          songPlays: new Map(),
        }
        acc.set(key, a)
      }
      a.stat.weight += share
      a.stat.byMonth[play.at.month] += share
      a.spellings.set(spelling, (a.spellings.get(spelling) ?? 0) + 1)
      a.songPlays.set(play.song, (a.songPlays.get(play.song) ?? 0) + 1)
    }
  }
  const list = [...acc.values()].map(({ stat, spellings, songPlays }) => ({
    ...stat,
    name: [...spellings].sort((a, b) => b[1] - a[1])[0][0],
    songs: [...songPlays].sort((a, b) => b[1] - a[1]).map(([s]) => s),
  }))
  list.sort((a, b) => b.weight - a.weight)
  return { list, count: list.length }
}
