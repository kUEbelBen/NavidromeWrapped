/**
 * Unix-Zeit → Datum und Uhrzeit in der Zeitzone des Schnappschusses.
 *
 * Nicht die Zeitzone des Browsers: Wer im Urlaub in New York sein Wrapped
 * öffnet, soll trotzdem dieselben Tage und Uhrzeiten sehen wie zu Hause.
 */

export interface LocalTime {
  month: number // 0 = Januar … 11 = Dezember
  day: number // 1 … 31
  dayOfYear: number // 0 = 1. Januar
  weekday: number // 0 = Montag … 6 = Sonntag
  hour: number // 0 … 23
  minute: number
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Gibt eine Funktion zurück, die Unix-Sekunden in Ortszeit umrechnet. */
export function localClock(timezone: string): (unix: number) => LocalTime {
  // Intl kennt alle Zeitzonen samt Sommerzeit. formatToParts liefert die
  // Einzelteile (Jahr, Monat …) statt eines fertigen Textes.
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hourCycle: 'h23',
  })
  return (unix) => {
    const parts: Record<string, string> = {}
    for (const part of format.formatToParts(unix * 1000)) parts[part.type] = part.value
    const year = Number(parts.year)
    const month = Number(parts.month) - 1
    const day = Number(parts.day)
    // Tage seit dem 1. Januar, über UTC gerechnet (dort gibt es keine Sommerzeit)
    const dayOfYear = Math.round((Date.UTC(year, month, day) - Date.UTC(year, 0, 1)) / 86_400_000)
    return {
      month,
      day,
      dayOfYear,
      weekday: WEEKDAYS.indexOf(parts.weekday),
      hour: Number(parts.hour),
      minute: Number(parts.minute),
    }
  }
}
