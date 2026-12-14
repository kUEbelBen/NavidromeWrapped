import { describe, expect, it } from 'vitest'

import type { ComparisonEntry } from '../api/client'
import { rankLine } from './deck'

const peer = (label: string, minutes: number, me = false): ComparisonEntry => ({
  label,
  me,
  plays: Array(12).fill(0),
  minutes: [minutes, ...Array(11).fill(0)],
})

describe('rankLine', () => {
  it('nennt den Platz nach Minuten', () => {
    expect(
      rankLine([peer('Hörer A', 900), peer('Du', 600, true), peer('Hörer B', 10)], 600).join(''),
    ).toBe('Auf deinem Server bist du Platz 2 von 3. Du hast mehr gehört als 1 andere Person.')
  })

  it('rechnet in Tage am Stück um, wenn du allein auf dem Server bist', () => {
    expect(rankLine([peer('Du', 6493, true)], 6493).join('')).toBe(
      'Das sind rund 4,5 Tage am Stück.',
    )
  })
})
