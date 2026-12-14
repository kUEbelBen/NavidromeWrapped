/** Musikalisches Alter aus den Erscheinungsjahren. */
import type { SongStat } from './top'

export interface MusicAge {
  medianYear: number // Median der Erscheinungsjahre, gewichtet nach Wiedergaben
  age: number // so alt wärst du, wenn du mit 18 genau diese Musik entdeckt hättest
  decades: { decade: number; share: number }[] // Anteil der Wiedergaben, z. B. 2020 → 0.8
  oldest: SongStat
  newest: SongStat
}

export const DISCOVERY_AGE = 18
const MIN_SONGS = 5 // mit weniger Songs ist das Ergebnis Zufall

export function musicAge(songs: SongStat[], year: number): MusicAge | null {
  const known = songs.filter(
    (s) => s.song.year !== null && s.song.year > 1900 && s.song.year <= year,
  )
  if (known.length < MIN_SONGS) return null
  // Nach Jahr sortieren, bei Gleichstand den meistgehörten zuerst
  const sorted = [...known].sort((a, b) => a.song.year! - b.song.year! || b.plays - a.plays)
  const total = sorted.reduce((sum, s) => sum + s.plays, 0)

  let running = 0
  let medianYear = sorted[0].song.year!
  for (const s of sorted) {
    running += s.plays
    if (running >= total / 2) {
      medianYear = s.song.year!
      break
    }
  }

  const byDecade = new Map<number, number>()
  for (const s of sorted) {
    const d = Math.floor(s.song.year! / 10) * 10
    byDecade.set(d, (byDecade.get(d) ?? 0) + s.plays)
  }
  const newestYear = sorted[sorted.length - 1].song.year
  return {
    medianYear,
    // Jahre nach dem Wrapped-Jahr sind oben schon aussortiert, also mindestens 18.
    age: year - medianYear + DISCOVERY_AGE,
    decades: [...byDecade].map(([decade, n]) => ({ decade, share: n / total })),
    oldest: sorted[0],
    // der meistgehörte Song aus dem neuesten Jahr
    newest: sorted.find((s) => s.song.year === newestYear)!,
  }
}
