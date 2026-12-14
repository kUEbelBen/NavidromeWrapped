import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, login, me, mediaUrl, wrapped } from './client'
import { md5 } from './md5'

/** Eine Antwort, wie sie fetch liefern würde. */
function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status })
}

/**
 * Ersetzt fetch durch eine Attrappe, die nacheinander die angegebenen
 * Antworten liefert. vi.fn merkt sich jeden Aufruf, die Tests schauen danach
 * nach, was geschickt wurde.
 */
function fakeServer(...replies: Response[]) {
  const fetchMock = vi.fn(async () => {
    const next = replies.shift()
    if (!next) throw new Error('Keine Antwort mehr vorbereitet')
    return next
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('login', () => {
  it('schickt md5(Passwort + Salt), nie das Passwort', async () => {
    const server = fakeServer(reply(200, { id: 'u1', name: 'Ben' }))

    const user = await login('Ben', 'geheim')

    expect(user).toEqual({ id: 'u1', name: 'Ben' })
    const [url, init] = server.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/login')
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body as string)
    expect(body.user).toBe('Ben')
    expect(body.salt).toMatch(/^[0-9a-f]{12}$/)
    expect(body.token).toBe(md5('geheim' + body.salt))
    expect(init.body).not.toContain('geheim')
  })

  it('nimmt für jede Anmeldung einen neuen Salt', async () => {
    const server = fakeServer(reply(200, {}), reply(200, {}))
    await login('Ben', 'geheim')
    await login('Ben', 'geheim')
    const salts = server.mock.calls.map(
      (call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string).salt,
    )
    expect(salts[0]).not.toBe(salts[1])
  })

  it('reicht die Fehlermeldung des Backends weiter', async () => {
    fakeServer(reply(401, { detail: 'Benutzername oder Passwort falsch' }))
    await expect(login('Ben', 'falsch')).rejects.toEqual(
      new ApiError(401, 'Benutzername oder Passwort falsch'),
    )
  })

  it('meldet verständlich, wenn der Server nicht antwortet', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(login('Ben', 'x')).rejects.toThrow('Der Server ist gerade nicht erreichbar.')
  })
})

describe('me', () => {
  it('ist null, wenn niemand angemeldet ist', async () => {
    fakeServer(reply(401, { detail: 'Nicht angemeldet' }))
    expect(await me()).toBeNull()
  })

  it('wirft andere Fehler weiter', async () => {
    fakeServer(reply(500, 'kaputt'))
    await expect(me()).rejects.toThrow('Unerwarteter Fehler (500).')
  })
})

describe('wrapped', () => {
  it('fragt nach, solange der Schnappschuss noch erstellt wird', async () => {
    const server = fakeServer(
      reply(202, { status: 'creating' }),
      reply(202, { status: 'creating' }),
      reply(200, { year: 2026 }),
    )
    const onWaiting = vi.fn()
    const sleep = vi.fn(async () => {})

    const snapshot = await wrapped(2026, { onWaiting, sleep, interval: 1500 })

    expect(snapshot).toEqual({ year: 2026 })
    expect(server).toHaveBeenCalledTimes(3)
    expect(onWaiting).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledWith(1500)
  })

  it('gibt bei "keine Wiedergaben" auf, statt endlos zu fragen', async () => {
    fakeServer(reply(404, { detail: 'Keine Wiedergaben in 2025' }))
    await expect(wrapped(2025)).rejects.toThrow('Keine Wiedergaben in 2025')
  })
})

describe('mediaUrl', () => {
  it('macht aus Verweisen Adressen', () => {
    expect(mediaUrl('c/' + 'a'.repeat(32))).toBe(`/medien/cover/${'a'.repeat(32)}.jpg?v=2`)
    expect(mediaUrl('a/' + 'b'.repeat(32))).toBe(`/medien/audio/${'b'.repeat(32)}.mp3?v=2`)
  })
})
