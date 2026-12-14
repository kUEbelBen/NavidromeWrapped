/** Kleine Helfer für Karten, die etwas im Takt der Story bewegen. */

/** Wert auf den Bereich min … max begrenzen. */
export const clamp = (v: number, min = 0, max = 1): number => Math.min(max, Math.max(min, v))

/** Schnell los, sanft ankommen (für hochzählende Zahlen). */
export const easeOut = (k: number): number => 1 - (1 - k) ** 3

/**
 * Fortschritt 0 … 1 einer Bewegung, die bei `start` ms beginnt und `length` ms
 * dauert, gemessen an der Kartenzeit t.
 */
export const phase = (t: number, start: number, length: number): number =>
  easeOut(clamp((t - start) / length))

/** Gleiche Eingabe, gleiche Zahl: für Farben und Positionen, die "zufällig"
 *  aussehen, aber bei jedem Öffnen gleich bleiben sollen. */
export function hash(text: string): number {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
