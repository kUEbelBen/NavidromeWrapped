/** Neu entdeckte Künstler, Sound-Status und Fakten zu den Top-Songs. */
import type { Snapshot } from '../api/client'
import { months } from './prepare'
import type { SongStat, Tops } from './top'
import type { Totals } from './totals'

// ── Neu entdeckt ─────────────────────────────────────────────────────────────

export interface Discovery {
  newArtists: number // Künstler, die im Vorjahr nicht vorkamen
  byMonth: number[] // in welchem Monat sie zum ersten Mal liefen
}

/**
 * Vergleicht mit dem Schnappschuss des Vorjahres (über Navidromes Künstler-IDs).
 * Ohne Vorjahr lässt sich nichts sagen, dann null.
 */
export function discovery(
  tops: Tops,
  previous: Snapshot | null,
  clockMonth: (unix: number) => number,
): Discovery | null {
  if (!previous) return null
  const known = new Set(previous.artists.map((a) => a.id))
  const byMonth = months()
  let newArtists = 0
  for (const a of tops.artists) {
    if (known.has(a.artist.id)) continue
    newArtists++
    byMonth[clockMonth(a.first)]++
  }
  return { newArtists, byMonth }
}

// ── Sound-Status ─────────────────────────────────────────────────────────────

export type StatusKey =
  | 'faithful' // Feste Beziehung
  | 'repeat' // Wiederholungstäter
  | 'newLove' // Frisch verliebt
  | 'complicated' // Es ist kompliziert
  | 'open' // Offene Beziehung
  | 'longTerm' // Langzeitbeziehung (wenn keine Schwelle erreicht ist)

export interface StatusValue {
  key: Exclude<StatusKey, 'longTerm'>
  value: number
  threshold: number
}

export interface SoundStatus {
  best: StatusKey
  list: StatusValue[] // alle Werte, für die Detailansicht
}

export function soundStatus(totals: Totals, tops: Tops, found: Discovery | null): SoundStatus {
  const totalSeconds = tops.songs.reduce((sum, s) => sum + s.seconds, 0)
  const top = tops.artists[0]
  const list: StatusValue[] = [
    // Anteil des Top-Künstlers an der Hörzeit
    { key: 'faithful', value: top ? top.seconds / totalSeconds : 0, threshold: 0.15 },
    // Wiedergaben pro Song
    { key: 'repeat', value: totals.plays / Math.max(1, tops.songs.length), threshold: 6 },
    // Anteil neu entdeckter Künstler (nur mit Vorjahr)
    {
      key: 'newLove',
      value: found ? found.newArtists / Math.max(1, tops.artists.length) : 0,
      threshold: 0.4,
    },
    // Wechsel des Monats-Lieblingskünstlers
    { key: 'complicated', value: tops.artistChanges, threshold: 7 },
    // Künstler pro 100 Wiedergaben
    { key: 'open', value: (tops.artists.length / Math.max(1, totals.plays)) * 100, threshold: 8 },
  ]
  // Gewonnen hat der Status, bei dem man am deutlichsten über der Schwelle liegt.
  let best: StatusKey = 'longTerm'
  let bestRatio = 1
  for (const s of list) {
    const ratio = s.value / s.threshold
    if (ratio >= bestRatio) {
      best = s.key
      bestRatio = ratio
    }
  }
  return { best, list }
}

// ── Fakten zu den Top-3-Songs (Countdown) ────────────────────────────────────

export type SongFact =
  | { kind: 'first'; month: number; plays: number } // Platz 1: seit wann und wie oft
  | { kind: 'mostDays'; days: number } // an mehr Tagen als jeder andere Song
  | { kind: 'weekStreak'; weeks: number } // so viele Wochen am Stück
  | { kind: 'oneDay'; plays: number } // so oft an einem einzigen Tag
  | { kind: 'plain'; plays: number; days: number }

/** Fakten für Platz 1, 2 und 3. Jede Art von Fakt kommt höchstens einmal vor. */
export function songFacts(songs: SongStat[]): SongFact[] {
  const maxDays = Math.max(0, ...songs.slice(0, 60).map((s) => s.days))
  const used = new Set<string>()
  return songs.slice(0, 3).map((s, i): SongFact => {
    if (i === 0) return { kind: 'first', month: s.firstMonth, plays: s.plays }
    if (!used.has('mostDays') && s.days === maxDays) {
      used.add('mostDays')
      return { kind: 'mostDays', days: s.days }
    }
    if (!used.has('weekStreak') && s.bestWeekStreak >= 3) {
      used.add('weekStreak')
      return { kind: 'weekStreak', weeks: s.bestWeekStreak }
    }
    if (!used.has('oneDay') && s.bestDay >= 4) {
      used.add('oneDay')
      return { kind: 'oneDay', plays: s.bestDay }
    }
    return { kind: 'plain', plays: s.plays, days: s.days }
  })
}
