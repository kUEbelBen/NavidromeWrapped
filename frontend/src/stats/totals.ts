/** Minuten, Hörtage und Spitzenwerte. */
import { dayKey, largest, months, type Prepared } from './prepare'

export interface Totals {
  plays: number
  minutes: number
  minutesByMonth: number[]
  playsByMonth: number[]
  daysByMonth: number[] // Tage mit Musik pro Monat
  activeDays: number
  peakDay: { month: number; day: number; minutes: number } | null
  peakMonth: number | null // 0 … 11
  peakHour: number | null // 0 … 23
  minutesByHour: number[]
}

export function totals({ plays }: Prepared): Totals {
  const seconds = months()
  const playsByMonth = months()
  const daysByMonth = months()
  const byHour = Array<number>(24).fill(0)
  const byDay = new Map<number, { month: number; day: number; seconds: number }>()

  for (const play of plays) {
    const { month, day, hour } = play.at
    seconds[month] += play.seconds
    playsByMonth[month]++
    byHour[hour] += play.seconds
    let d = byDay.get(dayKey(play))
    if (!d) {
      byDay.set(dayKey(play), (d = { month, day, seconds: 0 }))
      daysByMonth[month]++
    }
    d.seconds += play.seconds
  }

  // Erst ganz am Ende runden, sonst summieren sich die Rundungsfehler.
  const toMinutes = (s: number) => Math.round(s / 60)
  const peak = largest(byDay.values(), (d) => d.seconds)
  const total = seconds.reduce((a, b) => a + b, 0)
  return {
    plays: plays.length,
    minutes: toMinutes(total),
    minutesByMonth: seconds.map(toMinutes),
    playsByMonth,
    daysByMonth,
    activeDays: byDay.size,
    peakDay: peak ? { month: peak.month, day: peak.day, minutes: toMinutes(peak.seconds) } : null,
    peakMonth: total > 0 ? seconds.indexOf(Math.max(...seconds)) : null,
    peakHour: total > 0 ? byHour.indexOf(Math.max(...byHour)) : null,
    minutesByHour: byHour.map(toMinutes),
  }
}
