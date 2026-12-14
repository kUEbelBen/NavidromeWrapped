/**
 * Der Musikplan der Story: Welche Karte spielt welchen Song? Er wird einmal
 * beim Aufbau festgelegt, deshalb klingt jede Karte bei jedem Ansehen gleich,
 * auch wenn man zurückblättert. Nichts ist zufällig.
 *
 * - Karten mit eigenem Song spielen genau diesen.
 * - Karten mit einer Auswahl passender Songs (z. B. die meistgehörten des
 *   Top-Albums) nehmen den laufenden weiter, wenn er passt und noch nicht zu
 *   lange läuft, sonst den ersten passenden, der nicht gerade läuft.
 * - Karten ohne eigenen Song lassen den vorigen weiterlaufen, aber höchstens
 *   MAX_SONG_CARDS Karten lang. Danach kommt der nächste Ersatz-Song aus der
 *   Liste (meistgehörte zuerst), nie der laufende und nie einer, der auf den
 *   nächsten Song-Karten kommt (sonst würde der Countdown verraten).
 */
import type { Track } from '../audio/player.svelte'

export const MAX_SONG_CARDS = 3
const LOOKAHEAD = 3 // so viele kommende Song-Karten meidet ein Ersatz-Song

/** Pro Karte: ein fester Song, eine Auswahl passender Songs oder nichts */
export type CardMusic = Track | Track[] | null | undefined

export interface MusicSlot {
  track: Track | null
  filler: boolean // true = Ersatz-Song, die Karte hat keinen eigenen
}

const hasOwn = (m: CardMusic) => (Array.isArray(m) ? m.length > 0 : !!m)

export function planMusic(cards: CardMusic[], fillers: Track[]): MusicSlot[] {
  const plan: MusicSlot[] = []
  let current: Track | null = null
  let count = 0 // auf wie vielen Karten current schon läuft
  let next = 0 // nächster Ersatz-Song in der Liste

  cards.forEach((m, i) => {
    if (hasOwn(m)) {
      let track: Track
      if (Array.isArray(m)) {
        const keep =
          current !== null &&
          count < MAX_SONG_CARDS &&
          m.some((c) => c.preview === current!.preview)
        track = keep ? current! : (m.find((c) => c.preview !== current?.preview) ?? m[0])
      } else track = m!
      count = track.preview === current?.preview ? count + 1 : 1
      current = track
      plan.push({ track, filler: false })
      return
    }
    if (!current || count >= MAX_SONG_CARDS) {
      const soon = cards
        .slice(i + 1)
        .filter(hasOwn)
        .slice(0, LOOKAHEAD)
        .flatMap((x) => (Array.isArray(x) ? x : [x!]))
        .map((t) => t.preview)
      const pick = nextFiller(fillers, next, [current?.preview, ...soon])
      if (pick) {
        next = pick.at + 1
        current = pick.track
        count = 0
      }
    }
    count++
    plan.push({ track: current, filler: true })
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
