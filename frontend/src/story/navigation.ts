/**
 * Bedienung der Story ohne DOM: Gesten, Mausrad, Tasten und die Uhr für den
 * Fortschrittsbalken. Die Story-Komponente reicht nur Zahlen herein, deshalb
 * lässt sich hier alles ohne Browser testen.
 */

export type Step = 'next' | 'prev'

/** Ab so vielen Pixeln zählt eine Bewegung als Wischen statt als Tippen. */
export const SWIPE_DISTANCE = 50

/**
 * Was eine Wischbewegung bedeutet. Nach oben wischen = weiter (wie bei
 * vertikalen Stories), nach unten = zurück, zur Seite = Sonderaktion der Karte
 * (z. B. Sammelkarte weglegen).
 */
export function swipe(dx: number, dy: number): Step | 'side' | null {
  if (Math.abs(dy) > SWIPE_DISTANCE && Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'next' : 'prev'
  if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) return 'side'
  return null
}

export function keyAction(key: string): Step | 'pause' | 'close' | null {
  if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(key)) return 'next'
  if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(key)) return 'prev'
  if (key === ' ') return 'pause'
  if (key === 'Escape') return 'close'
  return null
}

/**
 * Mausrad und Touchpad: Eine Bewegung soll genau eine Karte weiterblättern.
 * Touchpads schicken nach dem Loslassen noch über eine Sekunde lang
 * "Schwung"-Ereignisse. Eine neue Bewegung beginnt deshalb erst nach 250 ms Ruhe.
 */
export class WheelGesture {
  private lastEvent = -Infinity
  private sum = 0
  private used = false

  feed(deltaY: number, now: number): Step | null {
    if (now - this.lastEvent > 250) {
      this.sum = 0
      this.used = false
    }
    this.lastEvent = now
    if (this.used) return null
    this.sum += deltaY
    if (Math.abs(this.sum) <= 40) return null
    this.used = true
    return this.sum > 0 ? 'next' : 'prev'
  }
}

/** Stoppuhr für eine Karte, die man anhalten kann. Zeiten in Millisekunden. */
export class Progress {
  private start = 0
  private pausedAt: number | null = null

  restart(now: number): void {
    this.start = now
    this.pausedAt = null
  }

  pause(now: number): void {
    if (this.pausedAt === null) this.pausedAt = now
  }

  resume(now: number): void {
    if (this.pausedAt === null) return
    this.start += now - this.pausedAt // die Pause nicht mitzählen
    this.pausedAt = null
  }

  get paused(): boolean {
    return this.pausedAt !== null
  }

  elapsed(now: number): number {
    return (this.pausedAt ?? now) - this.start
  }
}

/**
 * Wie lange der Fortschrittsbalken einer Karte läuft: bis ihre letzte
 * Einblend-Animation fertig ist (endlose Hintergrund-Animationen zählen nicht),
 * mindestens aber `minimum` und 1 Sekunde.
 */
export function entranceDuration(animationEnds: number[], minimum = 0): number {
  const finite = animationEnds.filter((t) => Number.isFinite(t))
  return Math.max(1000, minimum, ...finite)
}
