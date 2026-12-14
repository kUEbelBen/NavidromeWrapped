import { describe, expect, it } from 'vitest'

import { minuteSteps, minutesAt, STEP_TIME } from './counter'

describe('minuteSteps', () => {
  it('nimmt nur Zwischenstufen unter 60 % der Endzahl, dann 70 % und die Endzahl', () => {
    const p = minuteSteps(6493)
    expect(p.steps).toEqual([100, 500, 2000, 4545, 6493])
    expect(p.words).toEqual(['Krass', 'Bravo', 'Wow', 'Crazy', 'Crazy'])
    expect(p.doneT).toBe(5 * STEP_TIME)
  })

  it('kommt mit wenigen Minuten zurecht', () => {
    expect(minuteSteps(50).steps).toEqual([35, 50])
  })
})

describe('minutesAt', () => {
  it('beginnt bei 0 und kommt an jeder Stufe genau an', () => {
    const { steps } = minuteSteps(6493)
    expect(minutesAt(0, steps)).toEqual({ i: 0, value: 0 })
    expect(minutesAt(STEP_TIME - 1, steps)).toEqual({ i: 0, value: 100 })
    expect(minutesAt(10 * STEP_TIME, steps)).toEqual({ i: 4, value: 6493 })
  })
})
