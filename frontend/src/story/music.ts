/**
 * Der Musikplan der Story: Welche Karte spielt welchen Song? Er wird einmal
 * beim Aufbau festgelegt, deshalb klingt jede Karte bei jedem Ansehen gleich,
 * auch wenn man zurückblättert. Nichts ist zufällig.
 *
 * - Karten, die einen bestimmten Song zeigen (fester Song), spielen genau diesen.
 * - Karten mit einer Auswahl passender Songs (z. B. die Songs eines Künstlers)
 *   nehmen einen, der in der Story noch nicht lief und auch nicht später als
 *   fester Song kommt. Hat die Karte davor dieselbe Auswahl, läuft deren Song
 *   einfach weiter.
 * - Karten ohne eigenen Song (Lücken):
 *   - Eine einzelne Lücke verlängert einfach den Song davor.
 *   - Ab zwei Karten kommt ein anderer Song aus der Ersatzliste (meistgehörte
 *     zuerst), der noch nicht lief und nicht später kommt. So verrät z. B. die
 *     Überleitung nicht den Countdown.
 */
import type { Track } from '../audio/player.svelte'

export const MAX_SONG_CARDS = 3 // so lange darf ein Song über Karten mit Auswahl/Lücken laufen

/** Pro Karte: ein fester Song, eine Auswahl passender Songs oder nichts */
export type CardMusic = Track | Track[] | null | undefined

export interface MusicSlot {
  track: Track | null
  filler: boolean // true = Ersatz-Song, die Karte hat keinen eigenen
}

const hasOwn = (m: CardMusic) => (Array.isArray(m) ? m.length > 0 : !!m)

export function planMusic(cards: CardMusic[], fillers: Track[]): MusicSlot[] {
  const plan: MusicSlot[] = []
  const played = new Set<string>() // was in der Story schon lief
  let current: Track | null = null
  let count = 0 // auf wie vielen Karten current schon läuft

  // Feste Songs ab Karte i: die sollen vorher möglichst nicht schon laufen
  const fixedFrom = (i: number) =>
    new Set(
      cards
        .slice(i)
        .filter((m): m is Track => !!m && !Array.isArray(m))
        .map((m) => m.preview),
    )
  // Bester Kandidat: noch nicht gelaufen und nicht später fest, sonst nur
  // nicht gelaufen, sonst wenigstens nicht der laufende
  const best = (options: Track[], reserved: Set<string>): Track | undefined =>
    options.find((o) => !played.has(o.preview) && !reserved.has(o.preview)) ??
    options.find((o) => !played.has(o.preview)) ??
    options.find((o) => o.preview !== current?.preview)

  const use = (track: Track | null, filler: boolean) => {
    count = track && track.preview === current?.preview ? count + 1 : 1
    current = track
    if (track) played.add(track.preview)
    plan.push({ track, filler })
  }

  cards.forEach((m, i) => {
    if (m && !Array.isArray(m)) return use(m, false) // fester Song

    if (Array.isArray(m) && m.length) {
      // Weiterlaufen nur, wenn die Karte davor dieselbe Auswahl hatte (z. B.
      // Überleitung und Karte zum selben Album). Bei einer neuen Auswahl, etwa
      // dem nächsten Künstler, kommt ein Song, der noch nicht lief.
      const prev = cards[i - 1]
      const same =
        Array.isArray(prev) &&
        prev.length === m.length &&
        prev.every((p, k) => p.preview === m[k].preview)
      const keep =
        same &&
        current !== null &&
        count < MAX_SONG_CARDS &&
        m.some((c) => c.preview === current!.preview)
      return use(keep ? current : (best(m, fixedFrom(i + 1)) ?? m[0]), false)
    }

    // Lücke: Wie lang ist sie insgesamt, und wie weit sind wir drin?
    let start = i
    while (start > 0 && !hasOwn(cards[start - 1])) start--
    let end = i
    while (end + 1 < cards.length && !hasOwn(cards[end + 1])) end++
    const single = start === end
    const fresh = i === start // erste Karte der Lücke

    if (current && (single || (!fresh && count < MAX_SONG_CARDS))) return use(current, true)
    // Neuer Ersatz-Song; dabei auch die Auswahl der nächsten Karte meiden
    const next = cards[end + 1]
    const reserved = fixedFrom(i + 1)
    if (Array.isArray(next)) next.forEach((n) => reserved.add(n.preview))
    use(best(fillers, reserved) ?? current, true)
  })
  return plan
}

/** Der nächste Ersatz-Song ab Position from, der keinem der gemiedenen entspricht. */
export function nextFiller(
  fillers: Track[],
  from: number,
  avoid: (string | undefined)[],
): { track: Track; at: number } | null {
  for (let k = 0; k < fillers.length; k++) {
    const at = (from + k) % fillers.length
    if (!avoid.includes(fillers[at].preview)) return { track: fillers[at], at }
  }
  return null
}
