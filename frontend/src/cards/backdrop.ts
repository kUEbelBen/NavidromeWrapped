/** Hintergrund einer Karte, als kurze Beschreibung (siehe Bg.svelte). */
export type BackdropDef =
  | { kind: 'blobs'; colors?: string[] }
  | { kind: 'glow'; color: string }
  | { kind: 'waves'; colors?: string[] }
  | { kind: 'none' }

// Kurzformen, damit TypeScript die Art ("blobs" …) nicht zu "string" verallgemeinert
export const blobs = (colors?: string[]): BackdropDef => ({ kind: 'blobs', colors })
export const glow = (color: string): BackdropDef => ({ kind: 'glow', color })
export const waves = (colors?: string[]): BackdropDef => ({ kind: 'waves', colors })

// Farben aus dem Prototyp
export const RIB = ['#ff5a4e', '#3fd28a', '#5d7bff', '#5ff3e5']
export const VIOLET_WAVES = ['#6c5cff', '#9ad43a']
