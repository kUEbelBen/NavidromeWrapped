<script lang="ts">
  // Detailansicht wie im Prototyp (openSheet): fährt von unten hoch, lässt sich
  // am Griff oder an der Überschrift nach unten wegziehen. Das Aussehen steht
  // in story/story.css (#sheet, .panel, .tl, .mc …).
  import Cover from '../cards/Cover.svelte'
  import { MONTHS, num } from '../cards/format'
  import { monthBars, type SheetDef } from './sheet'

  let {
    def,
    onClose,
    toast,
  }: { def: SheetDef; onClose: () => void; toast: (text: string) => void } = $props()

  let shown = $state(false) // erst nach dem ersten Bild "open" setzen, sonst fährt nichts hoch
  let moreOpen = $state(false)
  let expanded = $state(-1) // aufgeklappte Zeile
  let drag = $state(0)
  let dragging = $state(false)
  let startY: number | null = null

  $effect(() => {
    const frame = requestAnimationFrame(() => (shown = true))
    return () => cancelAnimationFrame(frame)
  })

  const decadeMax = $derived(Math.max(0, ...(def.decades ?? []).map((d) => d.share)))

  // ── Wegziehen am Griff oder an der Überschrift ──
  function down(e: PointerEvent) {
    startY = e.clientY
    drag = 0
    dragging = true
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (startY === null) return
    drag = Math.max(0, e.clientY - startY)
  }
  function up() {
    if (startY === null) return
    startY = null
    dragging = false
    const far = drag > 80
    drag = 0
    if (far) onClose()
  }
</script>

<div id="sheet" class:open={shown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="shade" onclick={onClose}></div>
  <div
    class="panel"
    role="dialog"
    aria-label={def.title}
    style:transform={drag ? `translateY(${drag}px)` : null}
    style:transition={dragging ? 'none' : null}
  >
    <div
      class="grab"
      role="presentation"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
    >
      <i></i>
    </div>
    <header
      role="presentation"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
    >
      <h3>{def.title}</h3>
      {#if def.sub}<p>{def.sub}</p>{/if}
    </header>
    <div class="body">
      {#if def.info}
        <p class="info">
          {def.info}{#if def.more}{#if moreOpen}<span class="more"> {def.more}</span>{:else}
              <button onclick={() => (moreOpen = true)}>… mehr anzeigen</button>{/if}{/if}
        </p>
      {/if}

      {#if def.share}
        {@const sh = def.share}
        <div class="shv">
          {#if sh.status === 'pending'}
            <p class="info">Bild wird erstellt …</p>
          {:else if sh.status === 'error'}
            <p class="info">
              Das Bild konnte nicht erstellt werden. Mach am besten einen Screenshot.
            </p>
          {:else}
            <img src={sh.url} alt="Vorschau des Bildes" />
            <div class="btns">
              {#if sh.canShare}<button class="btn" onclick={() => sh.share(toast)}>
                  Teilen
                </button>{/if}
              <button class="btn" class:ghost={sh.canShare} onclick={() => sh.save(toast)}>
                Bild speichern
              </button>
            </div>
            {#if !sh.canShare}
              <p class="info">
                Direktes Teilen geht in diesem Browser nicht. Speichere das Bild und teile es aus
                deiner Galerie.
              </p>
            {/if}
          {/if}
        </div>
      {/if}

      {#if def.lead}
        <p class="info" style="margin-top:4px"><b>{def.lead[0]}</b> · {def.lead[1]}</p>
      {/if}

      {#if def.decades}
        <div class="decs">
          {#each def.decades as d (d.label)}
            <div class="mc" class:pk={d.share === decadeMax}>
              <em>{Math.round(d.share * 100)} %</em>
              <i style="height:{8 + (d.share / decadeMax) * 80}px"></i>
              <span>{d.label}</span>
            </div>
          {/each}
        </div>
      {/if}

      {#if def.kv}
        <div class="kv">
          {#each def.kv as k (k.label)}
            <div>
              <b style:font-size={k.small ? '15px' : null}>{k.value}</b><small>{k.label}</small>
            </div>
          {/each}
        </div>
      {/if}

      {#if def.rows?.length}
        <div class="th">
          <span>#</span><span>{def.name ?? ''}</span><span>{def.col ?? ''}</span>
        </div>
        <ol class="tl">
          {#each def.rows as r, i (i)}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
            <li
              class:ex={!!r.months}
              class:me={r.me}
              class:x={expanded === i}
              onclick={() => r.months && (expanded = expanded === i ? -1 : i)}
            >
              <span class="n">{i + 1}</span>
              {#if r.mosaic}
                <div class="mos mini">
                  {#each r.mosaic as c, k (k)}
                    <Cover image={c.image} name={c.name} />
                  {/each}
                </div>
              {:else if r.cover}
                <Cover
                  kind="px"
                  size={38}
                  image={r.cover.image}
                  name={r.name}
                  round={r.cover.round}
                />
              {:else}
                <span></span>
              {/if}
              <div class="tx">
                <b>{r.name}</b>
                {#if r.sub}<small>{r.sub}</small>{/if}
              </div>
              <span class="v">{r.value}</span>
              <span class="ch">{r.months ? '▾' : ''}</span>
              {#if r.months}
                <div class="mb">
                  {#each monthBars(r.months) as m (m.month)}
                    <div class="mc" class:pk={m.peak}>
                      <em>{m.empty ? '' : (r.format ?? num)(m.value)}</em>
                      {#if m.empty}<u></u>{:else}<i
                          style="height:{m.height}px;animation-delay:{m.month * 0.03}s"
                        ></i>{/if}
                      {#if m.peak}<span>{MONTHS[m.month]}</span>{/if}
                    </div>
                  {/each}
                </div>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </div>
  </div>
</div>
