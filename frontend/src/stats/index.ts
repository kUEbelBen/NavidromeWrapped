/**
 * Alle Berechnungen für ein Wrapped an einem Ort.
 *
 * Rein: der Schnappschuss (und, wenn vorhanden, der des Vorjahres).
 * Raus: fertige Zahlen und Listen für die Karten. Keine Anzeige, kein DOM –
 * deshalb lässt sich hier alles mit einfachen Tests prüfen.
 */
import type { Snapshot } from '../api/client'
import { musicAge, type MusicAge } from './age'
import { genres, type Genres } from './genres'
import { prepare, type Play } from './prepare'
import { sessions, type Sessions } from './sessions'
import {
  discovery,
  songFacts,
  soundStatus,
  type Discovery,
  type SongFact,
  type SoundStatus,
  type StatusKey,
} from './status'
import { localClock } from './time'
import { tops, type Tops } from './top'
import { totals, type Totals } from './totals'

export interface WrappedStats {
  snapshot: Snapshot
  first: Play | null // die erste Wiedergabe des Jahres
  last: Play | null
  totals: Totals
  tops: Tops
  genres: Genres
  age: MusicAge | null
  sessions: Sessions
  discovery: Discovery | null // null, wenn es keinen Vorjahres-Schnappschuss gibt
  status: SoundStatus
  facts: SongFact[] // für die Top-3-Songs
}

export function computeStats(snapshot: Snapshot, previous: Snapshot | null = null): WrappedStats {
  const prepared = prepare(snapshot)
  const t = totals(prepared)
  const top = tops(prepared)
  const clock = localClock(snapshot.timezone)
  const found = discovery(top, previous, (unix) => clock(unix).month)
  const { plays } = prepared
  return {
    snapshot,
    first: plays[0] ?? null,
    last: plays[plays.length - 1] ?? null,
    totals: t,
    tops: top,
    genres: genres(prepared),
    age: musicAge(top.songs, snapshot.year),
    sessions: sessions(prepared),
    discovery: found,
    status: soundStatus(t, top, found),
    facts: songFacts(top.songs),
  }
}

export type {
  MusicAge,
  Genres,
  Sessions,
  Discovery,
  SoundStatus,
  SongFact,
  StatusKey,
  Tops,
  Totals,
  Play,
}
