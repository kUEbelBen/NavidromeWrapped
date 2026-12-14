/**
 * Der Minutenzähler aus dem Prototyp ("4 minutes"): Er springt über feste
 * Zwischenstufen zur Endzahl. Jede Stufe hat ihr eigenes Wort und ihre Farbe.
 */
import { clamp, easeOut } from './motion'

export const STEP_TIME = 1250 // ms pro Stufe

export function minuteSteps(minutes: number) {
  const steps = [100, 500, 2000, 10000].filter((v) => v < minutes * 0.6)
  steps.push(Math.round(minutes * 0.7), minutes)
  const words = ['Nice', 'Krass', 'Bravo', 'Wow', 'Crazy', 'Crazy'].slice(-steps.length)
  const colors = ['#8ff3ff', '#3cc7c0', '#a395ff', '#ff8ad8', '#c8f45a', '#c8f45a'].slice(
    -steps.length,
  )
  return { steps, words, colors, doneT: steps.length * STEP_TIME }
}

/** Stand zur Kartenzeit t: welche Stufe (i) und welche Zahl */
export function minutesAt(t: number, steps: number[]) {
  const i = clamp(Math.floor(t / STEP_TIME), 0, steps.length - 1)
  const k = clamp((t - i * STEP_TIME) / (STEP_TIME * 0.75))
  const from = i ? steps[i - 1] : 0
  return { i, value: Math.round(from + (steps[i] - from) * easeOut(k)) }
}
