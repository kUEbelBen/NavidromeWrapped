/** Beschreibung einer Karte, wie die Story sie braucht. */
import type { Component } from 'svelte'

import type { Track } from '../audio/player.svelte'
import type { SheetDef } from '../sheet/sheet'

/**
 * Was eine Karte bei der Story auslösen darf. Jede Karte bekommt ihre eigene
 * Fassung: accent() färbt nur ihre eigene Karte, play() wirkt nur, solange sie
 * gerade zu sehen ist.
 */
export interface CardApi {
  next(): void // zur nächsten Karte
  restart(): void // "Nochmal ansehen": zurück zur ersten Karte
  openSheet(def: SheetDef): void // eigene Detailansicht öffnen (z. B. Buchkapitel)
  openTop(): void // die Detailansicht des Knopfs unten rechts öffnen
  play(track: Track | null): void // Hörprobe wechseln
  accent(color: string): void // Akzentfarbe der Karte ändern (--acc)
  onSwipeX(fn: (() => void) | null): void // was beim Wischen zur Seite passiert
  toast(text: string): void // kurze Meldung unten
}

/**
 * Bekommt jede Karte zusätzlich zu ihren eigenen Props von der Story:
 * t = Millisekunden seit Beginn der Karte, ohne Pausen (im Prototyp "el0"),
 * active = die Karte ist gerade zu sehen.
 */
export interface CardProps {
  t: number
  active: boolean
  api: CardApi
}

export interface CardDef {
  key: string // eindeutig in der Story, z. B. "minutes"
  accent: string // Akzentfarbe der Karte (--acc)
  view: Component<Record<string, unknown> & CardProps>
  props: Record<string, unknown> // was die Komponente bekommt (ohne t, active, api)
  anim?: number // Balken läuft mindestens so lange (ms), z. B. für hochzählende Zahlen
  ctl?: number // ab dann erscheint die Leiste unten (ms); sonst nach höchstens 1,8 s
  last?: boolean // letzte Karte: kein "Weiter"
  // Hörprobe der Karte: ein fester Song oder eine Auswahl passender Songs. Der
  // Musikplan (music.ts) macht daraus genau einen, auch für Karten ohne.
  audio?: Track | Track[] | null
  filler?: boolean // vom Musikplan: Ersatz-Song, die Karte hat keinen eigenen
  sheet?: { label: string; build: () => SheetDef } // runder Knopf unten rechts ("TOP 20")
}

/**
 * Baut eine Karte und prüft dabei, dass die Props zur Komponente passen.
 * Danach "vergisst" TypeScript den genauen Typ, damit Karten mit
 * unterschiedlichen Props in eine Liste passen.
 */
export function card<P extends Record<string, unknown>>(
  def: Omit<CardDef, 'view' | 'props'> & { view: Component<P & CardProps>; props: P },
): CardDef {
  return def as unknown as CardDef
}
