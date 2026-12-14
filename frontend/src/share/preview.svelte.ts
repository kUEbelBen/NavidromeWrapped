/**
 * Bildvorschau zum Teilen (Prototyp: openShare). Schritt 1: Bild erstellen und
 * in der Detailansicht zeigen. Schritt 2: Antippen von "Teilen" öffnet sofort
 * das Teilen-Menü des Handys. Safari erlaubt das nur direkt bei einem Tippen,
 * deshalb wird das Bild vorher erstellt.
 */
export class SharePreview {
  status = $state<'pending' | 'ready' | 'error'>('pending')
  url = $state('')
  canShare = $state(false)
  #file: File | null = null

  constructor(
    make: () => Promise<Blob>,
    readonly filename: string,
    readonly title: string,
  ) {
    make()
      .then((blob) => {
        this.#file = new File([blob], filename, { type: 'image/png' })
        this.url = URL.createObjectURL(blob)
        this.canShare = !!navigator.canShare?.({ files: [this.#file] })
        this.status = 'ready'
      })
      .catch(() => (this.status = 'error'))
  }

  async share(toast: (text: string) => void) {
    if (!this.#file) return
    try {
      await navigator.share({ files: [this.#file], title: this.title })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Teilen nicht möglich, speichere das Bild')
    }
  }

  save(toast: (text: string) => void) {
    if (!this.url) return
    const a = document.createElement('a')
    a.download = this.filename
    a.href = this.url
    document.body.appendChild(a)
    a.click()
    a.remove()
    toast('Bild gespeichert')
  }

  dispose() {
    if (this.url) URL.revokeObjectURL(this.url)
  }
}
