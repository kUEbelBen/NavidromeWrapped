import { describe, expect, it } from 'vitest'

import type { Track } from '../audio/player.svelte'
import { planMusic } from './music'

const t = (name: string): Track => ({ preview: name, title: name, artist: '' })
const names = (plan: ReturnType<typeof planMusic>) => plan.map((s) => s.track?.preview ?? '-')

describe('planMusic', () => {
  const fillers = [t('F1'), t('F2'), t('F3')]

  it('spielt feste Songs genau so, wie die Karten sie zeigen', () => {
    expect(names(planMusic([t('A'), t('B'), t('A')], fillers))).toEqual(['A', 'B', 'A'])
  })

  it('verlängert bei einer einzelnen Lücke den Song davor', () => {
    const plan = planMusic([t('A'), null, t('B')], fillers)
    expect(names(plan)).toEqual(['A', 'A', 'B'])
    expect(plan.map((s) => s.filler)).toEqual([false, true, false])
  })

  it('spielt in einer längeren Lücke einen anderen Song, der noch nicht lief', () => {
    const plan = planMusic([t('F1'), null, null, t('B')], fillers)
    expect(names(plan)).toEqual(['F1', 'F2', 'F2', 'B'])
  })

  it('nimmt in einer Lücke keinen Song, der später als fester Song kommt', () => {
    const plan = planMusic([null, null, t('X'), t('F1'), t('F2')], fillers)
    expect(names(plan)).toEqual(['F3', 'F3', 'X', 'F1', 'F2'])
  })

  it('wechselt in einer sehr langen Lücke nach drei Karten', () => {
    expect(names(planMusic([null, null, null, null], fillers))).toEqual(['F1', 'F1', 'F1', 'F2'])
  })

  it('nimmt aus einer Auswahl einen Song, der noch nicht lief', () => {
    const plan = planMusic([t('A'), [t('A'), t('B'), t('C')], [t('B'), t('D')]], fillers)
    expect(names(plan)).toEqual(['A', 'B', 'D'])
  })

  it('lässt den Song weiterlaufen, wenn die Karte davor dieselbe Auswahl hat', () => {
    const pick = [t('A'), t('B')]
    expect(names(planMusic([pick, pick], fillers))).toEqual(['A', 'A'])
  })

  it('meidet in einer Auswahl Songs, die später fest kommen', () => {
    expect(names(planMusic([[t('A'), t('B')], t('A')], fillers))).toEqual(['B', 'A'])
  })

  it('ist bei gleicher Eingabe immer gleich', () => {
    const own = [t('A'), null, null, null, t('B'), null, [t('A'), t('C')], null, null]
    expect(names(planMusic(own, fillers))).toEqual(names(planMusic(own, fillers)))
  })

  it('bleibt still, wenn es keine Songs gibt', () => {
    expect(names(planMusic([null, null], []))).toEqual(['-', '-'])
  })
})
