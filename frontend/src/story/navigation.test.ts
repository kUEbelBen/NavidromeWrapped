import { describe, expect, it } from 'vitest'

import { entranceDuration, keyAction, Progress, swipe, WheelGesture } from './navigation'

describe('swipe', () => {
  it('nach oben wischen blättert weiter, nach unten zurück', () => {
    expect(swipe(0, -80)).toBe('next')
    expect(swipe(10, 80)).toBe('prev')
  })

  it('kurze Bewegungen sind kein Wischen', () => {
    expect(swipe(20, -40)).toBeNull()
  })

  it('zur Seite ist eine eigene Geste', () => {
    expect(swipe(-90, 30)).toBe('side')
    expect(swipe(60, -70)).toBe('next') // eher senkrecht
  })
})

describe('keyAction', () => {
  it.each([
    ['ArrowDown', 'next'],
    ['ArrowRight', 'next'],
    ['PageUp', 'prev'],
    [' ', 'pause'],
    ['Escape', 'close'],
    ['a', null],
  ])('%j → %s', (key, action) => {
    expect(keyAction(key)).toBe(action)
  })
})

describe('WheelGesture', () => {
  it('blättert erst ab einer gewissen Strecke', () => {
    const wheel = new WheelGesture()
    expect(wheel.feed(20, 0)).toBeNull()
    expect(wheel.feed(25, 16)).toBe('next')
  })

  it('blättert pro Bewegung nur einmal, auch wenn das Touchpad nachschwingt', () => {
    const wheel = new WheelGesture()
    expect(wheel.feed(100, 0)).toBe('next')
    for (let t = 16; t < 1500; t += 16) expect(wheel.feed(30, t)).toBeNull()
    // erst nach 250 ms Ruhe beginnt eine neue Bewegung
    expect(wheel.feed(-100, 1800)).toBe('prev')
  })
})

describe('Progress', () => {
  it('zählt Pausen nicht mit', () => {
    const p = new Progress()
    p.restart(1000)
    expect(p.elapsed(1500)).toBe(500)
    p.pause(1500)
    expect(p.paused).toBe(true)
    expect(p.elapsed(4000)).toBe(500)
    p.resume(4000)
    expect(p.elapsed(4200)).toBe(700)
  })

  it('startet bei jeder Karte neu und ist dann nicht pausiert', () => {
    const p = new Progress()
    p.restart(0)
    p.pause(100)
    p.restart(200)
    expect(p.paused).toBe(false)
    expect(p.elapsed(300)).toBe(100)
  })
})

describe('entranceDuration', () => {
  it('nimmt das Ende der letzten Animation, aber mindestens 1 Sekunde', () => {
    expect(entranceDuration([700, 2300])).toBe(2300)
    expect(entranceDuration([300])).toBe(1000)
    expect(entranceDuration([])).toBe(1000)
  })

  it('ignoriert endlose Animationen und beachtet die Mindestdauer der Karte', () => {
    expect(entranceDuration([Infinity, 900], 3500)).toBe(3500)
  })
})
