/**
 * Spielt die Hörproben der Story ab. Es gibt genau einen Player für die ganze
 * Seite: Jede Karte sagt nur, welcher Song zu ihr gehört, und der Player blendet
 * weich über. Ton aus gilt für alle Karten.
 */
import { mediaUrl } from '../api/client'

export interface Track {
  preview: string // Verweis aus dem Schnappschuss, z. B. "a/ab12…"
  title: string
  artist: string
}

const FADE = 400 // ms, Überblenden beim Kartenwechsel
const END_FADE = 900 // ms, Ausblenden am Ende der Hörprobe
const STORE = 'wrapped-volume' // Lautstärke bleibt im Browser gespeichert
const DEFAULT_VOLUME = 0.3

function savedVolume(): number {
  const v = Number(globalThis.localStorage?.getItem(STORE))
  return Number.isFinite(v) && v > 0 && v <= 1 ? v : DEFAULT_VOLUME
}

class Player {
  track = $state<Track | null>(null) // was gerade läuft (für die Pille oben)
  muted = $state(false)
  volume = $state(savedVolume()) // 0–1
  #audio: HTMLAudioElement | null = null
  #paused = false
  /** Wird gerufen, wenn die Hörprobe zu Ende ausgeblendet ist. Die Story
      entscheidet dann: denselben Song nochmal (replay) oder einen anderen (play). */
  onEnd: ((track: Track) => void) | null = null

  /** Song einer Karte abspielen; null = Stille. Gleicher Song läuft einfach weiter. */
  play(track: Track | null) {
    if (track?.preview === this.track?.preview) return
    this.#fadeOut()
    this.track = track
    if (!track) return
    const audio = new Audio(mediaUrl(track.preview))
    audio.volume = 0
    audio.muted = this.muted
    this.#watchEnd(audio, track)
    this.#audio = audio
    if (!this.#paused) this.#start(audio)
  }

  /** Den laufenden Song von vorn, mit Einblenden */
  replay() {
    const audio = this.#audio
    if (!audio) return
    audio.currentTime = 0
    if (!this.#paused) this.#start(audio)
  }

  // Kurz vor Schluss ausblenden, danach onEnd fragen, wie es weitergeht
  #watchEnd(audio: HTMLAudioElement, track: Track) {
    let ending = false
    const finish = () => {
      if (this.#audio === audio) this.onEnd?.(track)
    }
    audio.addEventListener('timeupdate', () => {
      const left = (audio.duration - audio.currentTime) * 1000
      if (!ending && this.#audio === audio && left < END_FADE + 100) {
        ending = true
        fade(audio, 0, undefined, END_FADE)
      }
    })
    audio.addEventListener('ended', () => {
      ending = false
      finish()
    })
    audio.addEventListener('seeked', () => (ending = false))
  }

  /** Story angehalten / weiter */
  pause(paused: boolean) {
    this.#paused = paused
    if (!this.#audio) return
    if (paused) this.#audio.pause()
    else this.#start(this.#audio)
  }

  toggleMute() {
    this.muted = !this.muted
    if (this.#audio) this.#audio.muted = this.muted
  }

  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, value))
    this.muted = this.volume === 0
    if (this.#audio) {
      this.#audio.volume = this.volume
      this.#audio.muted = this.muted
    }
    if (this.volume > 0) globalThis.localStorage?.setItem(STORE, String(this.volume))
  }

  /** Story geschlossen */
  stop() {
    this.#fadeOut()
    this.track = null
  }

  #start(audio: HTMLAudioElement) {
    // Ohne vorherigen Klick auf der Seite blockiert der Browser das Abspielen;
    // dann bleibt es eben still, die Story läuft trotzdem.
    audio.play().catch(() => {})
    fade(audio, this.volume)
  }

  #fadeOut() {
    const old = this.#audio
    this.#audio = null
    if (old) fade(old, 0, () => old.pause())
  }
}

// Pro Audio läuft immer nur eine Blende; eine neue beendet die alte.
const fades = new WeakMap<HTMLAudioElement, number>()

function fade(audio: HTMLAudioElement, to: number, done?: () => void, ms = FADE) {
  const id = (fades.get(audio) ?? 0) + 1
  fades.set(audio, id)
  const from = audio.volume
  const start = performance.now()
  const step = () => {
    if (fades.get(audio) !== id) return
    const k = Math.min(1, (performance.now() - start) / ms)
    audio.volume = from + (to - from) * k
    if (k < 1) requestAnimationFrame(step)
    else done?.()
  }
  requestAnimationFrame(step)
}

export const player = new Player()
