import { describe, expect, it } from 'vitest'

import type { Track } from '../audio/player.svelte'
import { planMusic } from './music'

const t = (name: string): Track => ({ preview: name, title: name, artist: '' })
const names = (plan: ReturnType<typeof planMusic>) => plan.map((s) => s.track?.preview ?? '-')

describe('planMusic', () => {
  const fillers = [t('F1'), t('F2'), t('F3')]

  it('lässt einen Song höchstens drei Karten laufen, dann kommt ein Ersatz-Song', () => {
    const plan = planMusic([t('A'), null, null, null, null], fillers)
    expect(names(plan)).toEqual(['A', 'A', 'A', 'F1', 'F1'])
    expect(plan.map((s) => s.filler)).toEqual([false, true, true, true, true])
  })

  it('nimmt keinen Ersatz-Song, der auf den nächsten Song-Karten kommt', () => {
    const plan = planMusic([null, t('F1'), t('F2')], fillers)
    expect(names(plan)).toEqual(['F3', 'F1', 'F2'])
  })

  it('wählt aus einer Auswahl einen anderen Song, wenn der laufende schon lange läuft', () => {
    const plan = planMusic([t('A'), t('A'), t('A'), [t('A'), t('B')], [t('A'), t('B')]], fillers)
    expect(names(plan)).toEqual(['A', 'A', 'A', 'B', 'B'])
  })

  it('lässt den laufenden Song weiterlaufen, wenn er zur Auswahl passt', () => {
    const plan = planMusic([t('B'), [t('A'), t('B')]], fillers)
    expect(names(plan)).toEqual(['B', 'B'])
  })

  it('ist bei gleicher Eingabe immer gleich', () => {
    const own = [t('A'), null, null, null, t('B'), null, null, null, null]
    expect(names(planMusic(own, fillers))).toEqual(names(planMusic(own, fillers)))
  })

  it('zählt eine eigene Karte mit demselben Song weiter', () => {
    const plan = planMusic([t('A'), null, t('A'), null], fillers)
    expect(names(plan)).toEqual(['A', 'A', 'A', 'F1'])
  })

  it('bleibt still, wenn es keine Songs gibt', () => {
    expect(names(planMusic([null, null], []))).toEqual(['-', '-'])
  })
})
