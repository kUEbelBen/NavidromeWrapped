/** Hör-Sessions: Was lief nach einer Pause zuerst, was lief direkt nacheinander? */
import type { Prepared } from './prepare'

export const SESSION_GAP = 30 * 60 // ab 30 Minuten Stille beginnt eine neue Session
export const PAIR_GAP = 10 * 60 // "direkt nacheinander": weniger als 10 Minuten dazwischen

export interface Sessions {
  count: number
  intros: { song: number; count: number }[] // erster Song einer Session, häufigste zuerst
  pairs: { a: number; b: number; count: number }[] // Songs direkt nacheinander, egal in welcher Reihenfolge
}

export function sessions({ plays }: Prepared): Sessions {
  let count = 0
  let previousEnd = -Infinity
  let previous: number | null = null
  const intros = new Map<number, number>()
  const pairs = new Map<string, { a: number; b: number; count: number }>()

  for (const play of plays) {
    const gap = play.time - previousEnd
    if (gap >= SESSION_GAP) {
      count++
      intros.set(play.song, (intros.get(play.song) ?? 0) + 1)
    } else if (previous !== null && previous !== play.song && gap < PAIR_GAP) {
      const [a, b] = previous < play.song ? [previous, play.song] : [play.song, previous]
      const key = `${a}>${b}`
      const pair = pairs.get(key) ?? { a, b, count: 0 }
      pair.count++
      pairs.set(key, pair)
    }
    previousEnd = play.time + play.seconds
    previous = play.song
  }
  return {
    count,
    intros: [...intros].map(([song, n]) => ({ song, count: n })).sort((x, y) => y.count - x.count),
    pairs: [...pairs.values()].sort((x, y) => y.count - x.count),
  }
}
