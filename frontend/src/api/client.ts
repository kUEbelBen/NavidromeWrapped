/**
 * Alle Anfragen an das Wrapped-Backend an einer Stelle.
 *
 * Die Typen kommen aus schema.d.ts, die `npm run types` aus dem Backend
 * erzeugt. Ändert sich dort etwas, zeigt TypeScript hier sofort, was nicht
 * mehr passt.
 */
import { md5 } from './md5'
import type { components } from './schema'

// Kurze Namen für die Typen aus dem Backend
type Schemas = components['schemas']
export type UserInfo = Schemas['UserInfo']
export type YearInfo = Schemas['YearInfo']
export type Snapshot = Schemas['Snapshot']
export type Song = Schemas['Song']
export type Album = Schemas['Album']
export type Artist = Schemas['Artist']
export type Playlist = Schemas['Playlist']
export type ComparisonEntry = Schemas['ComparisonEntry']

const API = '/api'

/** Fehler mit HTTP-Status und einer Meldung, die man so anzeigen kann. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Eine Anfrage schicken. Bei Fehlern (4xx, 5xx) wird ein ApiError geworfen. */
async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(API + path, {
      ...init,
      // Das Sitzungs-Cookie mitschicken (gleiche Adresse, also erlaubt)
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    // fetch selbst scheitert nur, wenn der Server gar nicht antwortet
    throw new ApiError(0, 'Der Server ist gerade nicht erreichbar.')
  }
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response))
  }
  return response
}

/** FastAPI schickt Fehler als {"detail": "…"}. Sonst eine allgemeine Meldung. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') {
      return body.detail
    }
  } catch {
    // keine JSON-Antwort, z. B. eine Fehlerseite
  }
  return `Unerwarteter Fehler (${response.status}).`
}

// ── Anmeldung ────────────────────────────────────────────────────────────────

/** Zufälliger Salt aus 12 Hex-Zeichen, für jede Anmeldung neu. */
function newSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Bei Navidrome anmelden. Das Passwort verlässt den Browser nie: Geschickt
 * wird nur md5(Passwort + Salt), so wie es die Subsonic-Schnittstelle verlangt.
 */
export async function login(user: string, password: string): Promise<UserInfo> {
  const salt = newSalt()
  const response = await send('/login', {
    method: 'POST',
    body: JSON.stringify({ user, token: md5(password + salt), salt }),
  })
  return response.json()
}

export async function logout(): Promise<void> {
  await send('/logout', { method: 'POST' })
}

/** Wer ist angemeldet? null, wenn niemand (kein oder abgelaufenes Cookie). */
export async function me(): Promise<UserInfo | null> {
  try {
    return await (await send('/me')).json()
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

// ── Daten ────────────────────────────────────────────────────────────────────

export async function years(): Promise<YearInfo[]> {
  return (await send('/years')).json()
}

export interface WaitOptions {
  /** Wird bei jedem "wird noch erstellt" aufgerufen, z. B. für eine Anzeige. */
  onWaiting?: () => void
  /** Wie lange zwischen zwei Nachfragen gewartet wird (Millisekunden). */
  interval?: number
  /** Zum Testen austauschbar, damit Tests nicht wirklich warten. */
  sleep?: (ms: number) => Promise<void>
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Den eigenen Schnappschuss eines Jahres laden.
 *
 * Fehlt er noch, antwortet das Backend mit 202 ("wird erstellt") und erstellt
 * ihn im Hintergrund. Dann wird hier alle paar Sekunden erneut gefragt, bis er
 * da ist. Beim ersten Mal kann das etwa eine halbe Minute dauern.
 */
export async function wrapped(year: number, options: WaitOptions = {}): Promise<Snapshot> {
  const { onWaiting, interval = 2000, sleep = realSleep } = options
  for (;;) {
    const response = await send(`/wrapped/${year}`)
    if (response.status !== 202) return response.json()
    onWaiting?.()
    await sleep(interval)
  }
}

export async function comparison(year: number): Promise<ComparisonEntry[]> {
  return (await send(`/comparison/${year}`)).json()
}

// ── Medien ───────────────────────────────────────────────────────────────────

/**
 * Verweis aus dem Schnappschuss → Adresse der Datei.
 * "c/ab12…" → "/medien/cover/ab12….jpg", "a/ab12…" → ".../audio/ab12….mp3"
 */
// Wird hochgezählt, wenn Browser alte, gemerkte Antworten für Medien verwerfen
// sollen (2: früher wurde auch "nicht gefunden" ein Jahr lang gemerkt).
const MEDIA_VERSION = 2

export function mediaUrl(ref: string): string {
  const [kind, hash] = ref.split('/')
  const path = kind === 'c' ? `/medien/cover/${hash}.jpg` : `/medien/audio/${hash}.mp3`
  return `${path}?v=${MEDIA_VERSION}`
}
