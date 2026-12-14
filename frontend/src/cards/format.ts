import type { Snapshot } from '../api/client'
import type { Totals } from '../stats/totals'

/** Zahlen und Daten auf Deutsch, für alle Karten gleich. */

const whole = new Intl.NumberFormat('de-DE')

/** 2423 → "2.423" */
export const num = (n: number): string => whole.format(Math.round(n))

export const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]

/** Unix-Sekunden → "26. November", in der Zeitzone des Schnappschusses */
export function day(unix: number, timezone: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'long',
    timeZone: timezone,
  }).format(unix * 1000)
}

/** Unix-Sekunden → "23:33", in der Zeitzone des Schnappschusses */
export function time(unix: number, timezone: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(unix * 1000)
}

/** Künstler eines Songs als Text: "RAF Camora, Bonez MC" */
export function artistNames(snapshot: Snapshot, songIndex: number): string {
  return snapshot.music.songs[songIndex].artists.map((a) => snapshot.artists[a].name).join(', ')
}

/** Cover eines Songs: sein eigenes, sonst das seines Albums, sonst keins */
export function songCover(snapshot: Snapshot, songIndex: number): string | null {
  const song = snapshot.music.songs[songIndex]
  if (song.cover) return song.cover
  return song.album === null ? null : snapshot.albums[song.album].cover
}

/**
 * Die vier Bilder der Playlist-Collage: Cover der meistgehörten Songs, jedes
 * Album nur einmal (wie das Backend sie auswählt). Gibt es weniger als vier
 * verschiedene, wiederholen sie sich; gibt es keins, zeigt die Collage die
 * Initialen der Playlist.
 */
export function playlistMosaic(
  snapshot: Snapshot,
  songs: number[], // meistgehörte zuerst
  name: string,
): { image: string | null; name: string }[] {
  const seen = new Set<string>()
  const found: { image: string; name: string }[] = []
  for (const i of songs) {
    const image = songCover(snapshot, i)
    if (!image || seen.has(image)) continue
    seen.add(image)
    found.push({ image, name: snapshot.music.songs[i].title })
    if (found.length === 4) break
  }
  if (!found.length) return [0, 1, 2, 3].map(() => ({ image: null, name }))
  return [0, 1, 2, 3].map((k) => found[k % found.length])
}

/**
 * Unterzeile der Minuten-Karte. Spotify vergleicht hier mit allen Hörern; wir
 * rechnen die Minuten in Tage am Stück um und nennen den Spitzentag.
 */
export function minutesLine(totals: Totals): string {
  const days = totals.minutes / 1440
  const span =
    days >= 1
      ? `${days.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tage`
      : `${num(totals.minutes / 60)} Stunden`
  const peak = totals.peakDay
  const peakText = peak
    ? ` Am ${peak.day}. ${MONTHS[peak.month]} waren es allein ${num(peak.minutes)} Minuten.`
    : ''
  return `Das sind ${span} Musik am Stück.${peakText}`
}

/** Unix-Sekunden → "11. Nov." */
export function shortDay(unix: number, timezone: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(unix * 1000)
}

/** 0.0512 → "5,1 %" */
export const percent = (share: number): string =>
  `${(share * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`
