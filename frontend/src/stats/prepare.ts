/**
 * Bereitet die Wiedergaben einmal auf, damit nicht jede Berechnung selbst
 * Zeiten umrechnen und Songs nachschlagen muss.
 */
import type { Snapshot, Song } from '../api/client'
import { localClock, type LocalTime } from './time'

export interface Play {
  song: number // Nummer in snapshot.music.songs
  time: number // Unix-Sekunden
  at: LocalTime
  seconds: number // Länge des Songs (gezählt wird immer die volle Länge)
}

export interface Prepared {
  snapshot: Snapshot
  songs: Song[]
  plays: Play[] // zeitlich sortiert
}

export function prepare(snapshot: Snapshot): Prepared {
  const clock = localClock(snapshot.timezone)
  const songs = snapshot.music.songs
  const plays = snapshot.music.plays
    .map(([song, time]) => ({ song, time, at: clock(time), seconds: songs[song].duration }))
    .sort((a, b) => a.time - b.time)
  return { snapshot, songs, plays }
}

/** Zwölf Nullen, eine pro Monat. */
export const months = (): number[] => Array<number>(12).fill(0)

/** Schlüssel für einen Kalendertag, z. B. 344 für den 11. Dezember. */
export const dayKey = (play: Play): number => play.at.dayOfYear

/** Der Eintrag mit dem größten Wert (bei Gleichstand der erste). */
export function largest<T>(items: Iterable<T>, value: (item: T) => number): T | undefined {
  let best: T | undefined
  let bestValue = -Infinity
  for (const item of items) {
    const v = value(item)
    if (v > bestValue) {
      best = item
      bestValue = v
    }
  }
  return best
}
