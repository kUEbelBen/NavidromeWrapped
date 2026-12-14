/** Was eine Detailansicht ("TOP 20", "MEHR", Buchkapitel, Teilen) zeigt. */
import type { SharePreview } from '../share/preview.svelte'

export interface SheetRow {
  name: string
  sub?: string
  value: string
  cover?: { image: string | null; round?: boolean } // kleines Cover vor dem Namen
  mosaic?: { image: string | null; name: string }[] // statt cover: 2×2-Collage (Playlists)
  months?: number[] // 12 Werte; antippen klappt dann ein Monatsdiagramm auf
  format?: (v: number) => string // Beschriftung der Monatsbalken
  me?: boolean // eigene Zeile hervorheben
}

export interface SheetDef {
  title: string
  sub?: string // Zeitraum, z. B. "1. Januar – 10. Dezember"
  info?: string
  more?: string // ausklappbarer Zusatztext
  lead?: [string, string] // fette Zeile über der Tabelle, z. B. ["Dein Server", "Minuten im Jahr 2026"]
  decades?: { label: string; share: number }[] // Säulen pro Jahrzehnt
  kv?: { value: string; label: string; small?: boolean }[] // Kacheln (Buchkapitel)
  share?: SharePreview // Bildvorschau mit Teilen/Speichern
  name?: string // Spaltenkopf links, z. B. "Song"
  col?: string // Spaltenkopf rechts, z. B. "Wiedergaben"
  rows?: SheetRow[]
}

export interface MonthBar {
  month: number
  value: number
  height: number // in Pixeln, wie im Prototyp: 8 + Anteil · 70
  peak: boolean
  empty: boolean
}

/** Balken für das Monatsdiagramm (Prototyp: monBars). */
export function monthBars(values: number[]): MonthBar[] {
  const max = Math.max(0, ...values)
  const peak = max > 0 ? values.indexOf(max) : -1
  return values.map((value, month) => ({
    month,
    value,
    height: max > 0 ? 8 + (value / max) * 70 : 0,
    peak: month === peak && value > 0,
    empty: value <= 0,
  }))
}
