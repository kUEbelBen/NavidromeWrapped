/**
 * Zeichnet die Zusammenfassung als Bild (1080 × 1920, Story-Format), damit man
 * sie teilen oder speichern kann. Alles wird selbst auf ein Canvas gemalt, ohne
 * Zusatzpaket.
 */
import { mediaUrl } from '../api/client'

export interface SummaryImage {
  year: number
  artist: { name: string; image: string | null } | null
  artists: string[]
  songs: string[]
  minutes: string
  genre: string
}

const W = 1080
const H = 1920
const HEAD = '"Unbounded", system-ui, sans-serif'
const BODY = 'system-ui, sans-serif'

export async function summaryImage(data: SummaryImage): Promise<Blob> {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // Hintergrund mit den vier Farbflecken der Karte
  ctx.fillStyle = '#161518'
  ctx.fillRect(0, 0, W, H)
  for (const [x, y, color] of [
    [0.1, 0.12, '#ff5a4e'],
    [0.9, 0.18, '#3fd28a'],
    [0.25, 0.5, '#5d7bff'],
    [0.85, 0.45, '#5ff3e5'],
  ] as const) {
    const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, 620)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    ctx.globalAlpha = 0.55
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1

  ctx.fillStyle = '#ff8a7a'
  ctx.textAlign = 'center'
  ctx.font = `800 64px ${HEAD}`
  ctx.fillText('Dein Jahr in Musik', W / 2, 190)
  ctx.font = `700 40px ${HEAD}`
  ctx.fillStyle = '#fff'
  ctx.fillText(String(data.year), W / 2, 255)

  // Bild des Top-Künstlers
  const size = 520
  const ix = (W - size) / 2
  const iy = 320
  const img = data.artist?.image ? await loadImage(mediaUrl(data.artist.image)) : null
  ctx.save()
  roundRect(ctx, ix, iy, size, size, 24)
  ctx.clip()
  if (img) ctx.drawImage(img, ix, iy, size, size)
  else {
    ctx.fillStyle = '#7b5cff'
    ctx.fillRect(ix, iy, size, size)
  }
  ctx.restore()

  // Zwei Spalten: Top-Künstler und Top-Songs
  ctx.textAlign = 'left'
  const cols: [string, string[], number][] = [
    ['Top-Künstler', data.artists, 90],
    ['Top-Songs', data.songs, 570],
  ]
  for (const [title, list, x] of cols) {
    ctx.fillStyle = 'rgba(255,255,255,.7)'
    ctx.font = `600 34px ${BODY}`
    ctx.fillText(title, x, 960)
    ctx.font = `700 38px ${BODY}`
    list.slice(0, 5).forEach((line, i) => {
      ctx.fillStyle = 'rgba(255,255,255,.55)'
      ctx.fillText(String(i + 1), x, 1030 + i * 62)
      ctx.fillStyle = '#fff'
      ctx.fillText(fit(ctx, line, 380), x + 44, 1030 + i * 62)
    })
  }

  for (const [title, value, x] of [
    ['Gehörte Minuten', data.minutes, 90],
    ['Top-Genre', data.genre, 570],
  ] as const) {
    ctx.fillStyle = 'rgba(255,255,255,.7)'
    ctx.font = `600 34px ${BODY}`
    ctx.fillText(title, x, 1420)
    ctx.fillStyle = '#ff8a7a'
    ctx.font = `800 64px ${HEAD}`
    ctx.fillText(fit(ctx, value, 440), x, 1500)
  }

  ctx.fillStyle = 'rgba(255,255,255,.6)'
  ctx.textAlign = 'center'
  ctx.font = `600 32px ${BODY}`
  ctx.fillText('Navidrome Wrapped', W / 2, 1800)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild fehlgeschlagen'))), 'image/png'),
  )
}

/** Teilen (Handy) oder herunterladen (PC). */
export async function shareOrSave(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if ((error as Error).name === 'AbortError') return // abgebrochen: nichts tun
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Text mit "…" kürzen, bis er in die Breite passt */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > width) t = t.slice(0, -1)
  return t + '…'
}
