import { describe, expect, it } from 'vitest'

import { at, snapshot, song } from './fixture'
import { prepare } from './prepare'
import { sessions } from './sessions'

// Alle Songs sind 3 Minuten lang.
const s = snapshot({
  songs: [song('Intro'), song('Zwei'), song('Drei')],
  plays: [
    // Session 1: Intro → Zwei → Drei, lückenlos
    [0, at('2026-03-01T10:00+01:00')],
    [1, at('2026-03-01T10:03+01:00')],
    [2, at('2026-03-01T10:06+01:00')],
    // 29 Minuten nach Songende: noch dieselbe Session, aber kein Paar mehr
    [2, at('2026-03-01T10:38+01:00')],
    // Session 2: genau 30 Minuten Pause
    [0, at('2026-03-01T11:11+01:00')],
    [2, at('2026-03-01T11:14+01:00')], // Intro → Drei
    // Session 3
    [1, at('2026-03-02T09:00+01:00')],
    [0, at('2026-03-02T09:03+01:00')],
  ],
})
const result = sessions(prepare(s))

describe('sessions', () => {
  it('beginnt nach 30 Minuten Stille eine neue Session', () => {
    expect(result.count).toBe(3)
  })

  it('zählt den ersten Song jeder Session', () => {
    expect(result.intros).toEqual([
      { song: 0, count: 2 },
      { song: 1, count: 1 },
    ])
  })

  it('zählt Songs direkt nacheinander, egal in welcher Reihenfolge', () => {
    // 0→1, 1→2, 0→2, 1→0 ; die Wiederholung von 2 und die lange Pause zählen nicht
    expect(result.pairs).toEqual([
      { a: 0, b: 1, count: 2 },
      { a: 1, b: 2, count: 1 },
      { a: 0, b: 2, count: 1 },
    ])
  })
})
