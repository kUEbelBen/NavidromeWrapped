/**
 * Die Sätze für Sound-Status und Song-Fakten, Wortlaut aus dem Prototyp.
 * stats/ liefert nur Schlüssel und Zahlen; hier werden daraus Texte.
 * Bei Arrays wird jedes zweite Stück fett.
 */
import type { SongFact, StatusKey } from '../stats'
import { MONTHS, num } from './format'

const one = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
const pct = (v: number) => `${Math.round(v * 100)} %`

export const STATUS: Record<StatusKey, { name: string; emoji: string; why: string }> = {
  faithful: { name: 'Feste Beziehung', emoji: '💍', why: 'Anteil deines Top-Künstlers' },
  repeat: { name: 'Wiederholungstäter', emoji: '🔁', why: 'Wiedergaben pro Song' },
  newLove: { name: 'Frisch verliebt', emoji: '💘', why: 'Anteil neu entdeckter Künstler' },
  complicated: { name: 'Es ist kompliziert', emoji: '🌀', why: 'Wechsel des Monats-Lieblings' },
  open: { name: 'Offene Beziehung', emoji: '🦋', why: 'Künstler pro 100 Wiedergaben' },
  longTerm: { name: 'Langzeitbeziehung', emoji: '❤️', why: '' },
}

/** Wert eines Status so, wie die Detailansicht ihn zeigt ("23 %", "6,2×") */
export function statusShow(key: StatusKey, value: number): string {
  switch (key) {
    case 'faithful':
    case 'newLove':
      return pct(value)
    case 'repeat':
      return one.format(value) + '×'
    case 'complicated':
      return num(value) + '×'
    default:
      return one.format(value)
  }
}

export interface StatusContext {
  value: number
  topArtist: string
  newArtists: number
  artists: number
  activeDays: number
}

export function statusText(key: StatusKey, c: StatusContext): string {
  switch (key) {
    case 'faithful':
      return `Du bleibst ${c.topArtist} treu: ${pct(c.value)} deiner Hörzeit gingen an ${c.topArtist}.`
    case 'repeat':
      return `Im Schnitt lief jeder Song ${one.format(c.value)}-mal. Wenn dir etwas gefällt, dann richtig.`
    case 'newLove':
      return `${num(c.newArtists)} Künstler hast du dieses Jahr zum ersten Mal gehört. Da hat es oft gefunkt.`
    case 'complicated':
      return `Dein Lieblingskünstler des Monats hat ${num(c.value)}-mal gewechselt. Festlegen ist nicht so deins.`
    case 'open':
      return `${num(c.artists)} verschiedene Künstler. Du lässt dich gern überraschen.`
    case 'longTerm':
      return `An ${num(c.activeDays)} Tagen lief Musik. Ihr zwei seid einfach ein eingespieltes Team.`
  }
}

export function factText(fact: SongFact): string[] {
  switch (fact.kind) {
    case 'first':
      return [
        'Diesen Song hast du im ',
        MONTHS[fact.month],
        ' zum ersten Mal gespielt. Insgesamt hast du ihn ganze ',
        num(fact.plays),
        ' Mal angehört.',
      ]
    case 'mostDays':
      return [
        'Keinen anderen Song hast du an mehr Tagen gehört als diesen: ',
        num(fact.days),
        ' Tage. Ein echter Dauerbrenner!',
      ]
    case 'weekStreak':
      return [
        'Diesen Song hast du in ',
        String(fact.weeks),
        ' aufeinanderfolgenden Wochen angehört. Du bist einfach nicht davon losgekommen.',
      ]
    case 'oneDay':
      return ['An einem einzigen Tag lief er ', num(fact.plays), ' Mal. Da gab es kein Halten.']
    case 'plain':
      return ['', num(fact.plays), ' Mal gehört, an ', num(fact.days), ' verschiedenen Tagen.']
  }
}

/** 2024 → "mittleren 2020er Jahren" */
export function decadeText(year: number): string {
  const decade = Math.floor(year / 10) * 10
  const part = year % 10 < 4 ? 'frühen' : year % 10 < 7 ? 'mittleren' : 'späten'
  return `${part} ${decade}er Jahren`
}
