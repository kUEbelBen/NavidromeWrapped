import { describe, expect, it } from 'vitest'

import { at } from './fixture'
import { localClock } from './time'

const berlin = localClock('Europe/Berlin')

describe('localClock', () => {
  it('rechnet in deutscher Zeit, nicht in UTC', () => {
    // Silvester 23:30 UTC ist bei uns schon Neujahr 0:30
    const t = berlin(at('2026-12-31T23:30Z'))
    expect(t).toMatchObject({ month: 0, day: 1, dayOfYear: 0, hour: 0, minute: 30 })
  })

  it('kennt die Sommerzeit', () => {
    // 1. Juli 22:30 UTC = 2. Juli 0:30 Sommerzeit (UTC+2), ein Donnerstag
    const t = berlin(at('2026-07-01T22:30Z'))
    expect(t).toMatchObject({ month: 6, day: 2, hour: 0, weekday: 3 })
    expect(t.dayOfYear).toBe(182)
  })

  it('zählt Montag als ersten Wochentag', () => {
    expect(berlin(at('2026-12-07T12:00+01:00')).weekday).toBe(0) // Montag
    expect(berlin(at('2026-12-13T12:00+01:00')).weekday).toBe(6) // Sonntag
  })

  it('richtet sich nach der Zeitzone des Schnappschusses', () => {
    const utc = localClock('UTC')
    expect(utc(at('2026-12-31T23:30Z')).month).toBe(11)
  })
})
