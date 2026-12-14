<script lang="ts">
  // Die Story, 1:1 nach dem Prototyp (Abschnitte "player" und "input" in
  // prototyp/index.html): Alle Karten liegen übereinander, show() schiebt die
  // neue Karte von unten herein, die alte rutscht nach oben weg und blendet aus.
  // Aussehen: story.css (aus dem Prototyp kopiert).
  import { onMount } from 'svelte'

  import { player, type Track } from '../audio/player.svelte'
  import Sheet from '../sheet/Sheet.svelte'
  import type { SheetDef } from '../sheet/sheet'

  import type { CardApi, CardDef } from './card'
  import { nextFiller } from './music'
  import { entranceDuration, keyAction, swipe, WheelGesture } from './navigation'
  import './story.css'

  let {
    cards,
    year,
    fillers = [],
    onClose,
  }: { cards: CardDef[]; year: number; fillers?: Track[]; onClose: () => void } = $props()

  let cur = $state(-1) // aktuelle Karte
  let paused = $state(false)
  let times = $state<number[]>([]) // Kartenzeit je Karte (nur die aktuelle läuft)
  let sheet = $state<SheetDef | null>(null)
  let toastText = $state('')
  let volumeOpen = $state(false)

  let lastFrame = 0 // performance.now() beim letzten Bild
  let el0 = 0 // ms seit Beginn der Karte, ohne Pause und ohne offene Detailansicht
  let dur = 1000 // so lange läuft der Balken der aktuellen Karte
  const slides: HTMLElement[] = []
  let story: HTMLElement
  let bot: HTMLElement
  let nx: HTMLElement
  let prog: HTMLElement
  let progB: HTMLElement
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nur Nachschlagen, nichts wird angezeigt
  const swipeX = new Map<number, () => void>()
  const wheel = new WheelGesture()

  const s = $derived(cards[Math.max(0, cur)])

  // ── Karten zeigen (Prototyp: show) ──
  function show(i: number, dir?: number) {
    i = Math.min(cards.length - 1, Math.max(0, i))
    if (i === cur) return
    if (sheet) closeSheet()
    const prev = cur >= 0 ? slides[cur] : null
    const next = slides[i]
    dir = dir ?? (i > cur ? 1 : -1)
    if (prev) {
      prev.style.zIndex = '1'
      prev.classList.add('out')
      prev.classList.remove('on')
      prev.style.transition = 'transform .6s cubic-bezier(.65,0,.25,1),opacity .6s'
      prev.style.transform = `translateY(${dir >= 0 ? -30 : 30}%)`
      prev.style.opacity = '0'
      const p = prev
      setTimeout(() => {
        if (!p.classList.contains('on')) {
          p.style.visibility = 'hidden'
          p.classList.remove('out')
        }
      }, 650)
    }
    if (next.classList.contains('out')) {
      next.classList.remove('out')
      void next.offsetHeight
    }
    next.style.zIndex = '2'
    next.style.transition = 'none'
    next.style.visibility = 'visible'
    next.style.opacity = '1'
    next.style.transform = dir ? `translateY(${dir > 0 ? 100 : -100}%)` : 'none'
    void next.offsetHeight
    next.style.transition = 'transform .6s cubic-bezier(.65,0,.25,1)'
    next.style.transform = 'none'
    next.classList.add('on')

    cur = i
    lastFrame = performance.now()
    el0 = 0
    times[i] = 0
    // Leiste unten sofort (ohne Ausblenden) verstecken, bevor die Knöpfe der
    // neuen Karte erscheinen, sonst blitzen sie kurz auf.
    bot.style.transition = 'none'
    nx.style.transition = 'none'
    bot.classList.remove('vis', 'done')
    void bot.offsetHeight
    bot.style.transition = ''
    nx.style.transition = ''
    story.style.setProperty('--acc', cards[i].accent)
    dur = cardDuration(next, cards[i])
    music(i)
    setPause(false)
  }

  // ── Musik ── Welcher Song zu welcher Karte gehört, steht fest im Musikplan
  // (story/music.ts). So klingt jede Karte bei jedem Ansehen gleich.
  function music(i: number) {
    const a = cards[i].audio // nach dem Musikplan immer ein einzelner Song
    player.play((Array.isArray(a) ? a[0] : a) ?? null)
  }

  // Hörprobe zu Ende (schon ausgeblendet): Auf einer Karte mit eigenem Song
  // denselben nochmal, sonst der nächste Ersatz-Song aus der festen Liste.
  function songEnded() {
    if (cur < 0) return
    const c = cards[cur]
    if (!c.filler || !fillers.length) return player.replay()
    const at = fillers.findIndex((f) => f.preview === player.track?.preview)
    const next = cards.slice(cur + 1).find((x) => !x.filler && x.audio)?.audio
    const soon = (Array.isArray(next) ? next[0] : next)?.preview
    const pick = nextFiller(fillers, at + 1, [player.track?.preview, soon])
    if (pick) player.play(pick.track)
    else player.replay()
  }

  /* Der Balken dauert so lange wie die Einblend-Animationen der Karte (endlose
     Hintergrund-Bewegung zählt nicht) oder ein Zähler der Karte (anim). Mindestens 1 s. */
  function cardDuration(el: HTMLElement, c: CardDef) {
    const ends = el
      .getAnimations({ subtree: true })
      .filter((a) => a instanceof CSSAnimation)
      .map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0))
    return entranceDuration(ends, c.anim)
  }

  function tick() {
    if (cur < 0) return
    const c = cards[cur]
    const now = performance.now()
    if (!paused && !sheet) el0 += now - lastFrame // Detailansicht hält die Karte an, ohne "Pause"
    lastFrame = now
    times[cur] = el0
    const done = el0 >= dur
    bot.classList.toggle('vis', el0 > (c.ctl ?? Math.min(1800, dur)))
    bot.classList.toggle('done', done && !c.last)
    progB.style.width = Math.min(100, (el0 / dur) * 100) + '%'
    prog.classList.toggle('gone', done)
  }

  // Pause nur über den Knopf oben (oder die Leertaste)
  function setPause(v: boolean) {
    paused = v
    player.pause(v)
  }

  // ── Detailansicht ── Solange sie offen ist, steht die Karte still, die Musik
  // läuft weiter. Schließen geht sofort, ohne Animation.
  function openSheet(def: SheetDef | null | undefined) {
    if (def) sheet = def
  }

  function closeSheet() {
    sheet?.share?.dispose()
    sheet = null
  }

  function toast(text: string) {
    toastText = text
    setTimeout(() => {
      if (toastText === text) toastText = ''
    }, 2600)
  }

  // Was jede Karte bei der Story auslösen darf
  function api(i: number): CardApi {
    return {
      next: () => {
        if (cur === i) show(i + 1, 1)
      },
      restart: () => show(0, -1),
      openSheet,
      openTop: () => openSheet(cards[i].sheet?.build()),
      play: (track: Track | null) => {
        if (cur === i && track) player.play(track)
      },
      accent: (color) => slides[i]?.style.setProperty('--acc', color),
      onSwipeX: (fn) => (fn ? swipeX.set(i, fn) : swipeX.delete(i)),
      toast,
    }
  }
  const apis = $derived(cards.map((_, i) => api(i)))

  // ── Eingabe (Prototyp: input) ── Tippen und Festhalten tun nichts, nur Wischen
  let pd: { x: number; y: number } | null = null
  let noClickUntil = 0

  function onPointerDown(e: PointerEvent) {
    if (sheet || (e.target as Element).closest('.top, .bot, #sheet, .vol')) return
    pd = { x: e.clientX, y: e.clientY }
  }

  function endPd(e: PointerEvent | null) {
    if (!pd) return
    const p = pd
    pd = null
    if (!e) return
    const g = swipe(e.clientX - p.x, e.clientY - p.y)
    if (g === 'next' || g === 'prev') {
      noClickUntil = performance.now() + 400
      if (g === 'next') show(cur + 1, 1)
      else show(cur - 1, -1)
    } else if (g === 'side' && swipeX.has(cur)) {
      noClickUntil = performance.now() + 400
      swipeX.get(cur)!()
    }
  }

  // Nach dem Wischen keinen Klick auslösen
  function onClickCapture(e: MouseEvent) {
    if (performance.now() < noClickUntil) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  // Eine Mausrad-Bewegung = eine Karte. passive:false, damit die Seite nicht scrollt.
  function wheelHandler(el: HTMLElement) {
    const onWheel = (e: WheelEvent) => {
      if (sheet) return
      e.preventDefault()
      const step = wheel.feed(e.deltaY, performance.now())
      if (step === 'next') show(cur + 1, 1)
      else if (step === 'prev') show(cur - 1, -1)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (sheet) closeSheet()
      else onClose()
      return
    }
    if (sheet) return
    const action = keyAction(e.key)
    if (!action || action === 'close') return
    e.preventDefault()
    if (action === 'pause') setPause(!paused)
    else if (action === 'next') show(cur + 1, 1)
    else show(cur - 1, -1)
  }

  onMount(() => {
    times = cards.map(() => 0)
    player.onEnd = songEnded
    show(0, 0)
    let raf = requestAnimationFrame(function loop() {
      raf = requestAnimationFrame(loop)
      tick()
    })
    return () => {
      cancelAnimationFrame(raf)
      player.onEnd = null
      player.stop()
    }
  })
</script>

<svelte:window onkeydown={onKey} />

<div id="stage">
  <div
    id="story"
    class:paused
    bind:this={story}
    role="presentation"
    onpointerdown={onPointerDown}
    onpointerup={endPd}
    onpointercancel={() => endPd(null)}
    onclickcapture={onClickCapture}
    {@attach wheelHandler}
  >
    <div id="slides">
      {#each cards as c, i (c.key)}
        <section class="slide" style:--acc={c.accent} bind:this={slides[i]}>
          <c.view {...c.props} t={times[i] ?? 0} active={cur === i} api={apis[i]} />
        </section>
      {/each}
    </div>

    <div class="top">
      <button onclick={onClose} aria-label="Zurück">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      {#if player.track}
        <div id="pill">
          <span class="eq"><i></i><i></i><i></i></span>
          <span class="t"><b>{player.track.title}</b> · {player.track.artist}</span>
        </div>
      {:else}
        <div id="pill" class="yr">RÜCKBLICK {year}</div>
      {/if}
      <div class="r">
        <button onclick={() => setPause(!paused)} aria-label="Pause">
          {#if paused}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M7 4.5v15l13-7.5z" />
            </svg>
          {:else}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" /><rect
                x="14"
                y="5"
                width="4"
                height="14"
                rx="1"
              />
            </svg>
          {/if}
        </button>
        <button
          onclick={() => (volumeOpen = !volumeOpen)}
          aria-label="Lautstärke"
          aria-expanded={volumeOpen}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          >
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
            {#if player.muted}<path d="M17 9l5 6M22 9l-5 6" />{:else}<path
                d="M16.5 8.5a5 5 0 010 7"
              />{/if}
          </svg>
        </button>
      </div>
    </div>

    {#if volumeOpen}
      <!-- Lautstärke (neu gegenüber dem Prototyp, auf Wunsch) -->
      <div class="vol">
        <button onclick={() => player.toggleMute()}>{player.muted ? 'Ton an' : 'Stumm'}</button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={player.muted ? 0 : player.volume}
          style:--p="{(player.muted ? 0 : player.volume) * 100}%"
          oninput={(e) => player.setVolume(Number(e.currentTarget.value))}
          aria-label="Lautstärke"
        />
      </div>
    {/if}

    <div class="bot" bind:this={bot}>
      <div class="nx" bind:this={nx} style:visibility={s.last ? 'hidden' : 'visible'}>
        <span>Weiter</span>
        <button class="rb" onclick={() => show(cur + 1, 1)} aria-label="Weiter">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        </button>
      </div>
      <!-- "Diese Story teilen" braucht html2canvas (wie im Prototyp); bis das
           installiert ist, bleibt der Knopf versteckt. -->
      <button class="shr" style:visibility="hidden" tabindex="-1">Diese Story teilen</button>
      <button
        class="rb tb"
        style:visibility={s.sheet ? 'visible' : 'hidden'}
        onclick={() => openSheet(s.sheet?.build())}
      >
        {#each (s.sheet?.label ?? '').split(' ') as word, i (i)}{#if i}<br />{/if}{word}{/each}
      </button>
    </div>
    <div class="prog" bind:this={prog}><b bind:this={progB}></b></div>

    {#if sheet}
      <Sheet def={sheet} onClose={closeSheet} {toast} />
    {/if}
    {#if toastText}<div class="toast">{toastText}</div>{/if}
  </div>
</div>

<style>
  /* Lautstärke-Regler (nicht im Prototyp): wie die runden Knöpfe oben */
  .vol {
    position: absolute;
    z-index: 7;
    right: 12px;
    top: calc(56px + env(safe-area-inset-top, 0px));
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(240px, 70%);
    padding: 8px 12px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.55);
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
  }

  .vol button {
    border: 0;
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
    cursor: pointer;
    white-space: nowrap;
  }

  /* Eigener Regler statt des Browser-Standards: dünne Spur, links davon in
     Akzentfarbe gefüllt (--p), runder weißer Knopf */
  .vol input {
    flex: 1;
    height: 18px;
    margin: 0;
    background: transparent;
    cursor: pointer;
    appearance: none;
    -webkit-appearance: none;
  }
  .vol input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 4px;
    background: linear-gradient(
      90deg,
      var(--acc, #fff) var(--p),
      rgba(255, 255, 255, 0.25) var(--p)
    );
  }
  .vol input::-moz-range-track {
    height: 4px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.25);
  }
  .vol input::-moz-range-progress {
    height: 4px;
    border-radius: 4px;
    background: var(--acc, #fff);
  }
  .vol input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border: 0;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }
  .vol input::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border: 0;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }
</style>
