<script lang="ts">
  // Überleitungskarte: große Überschrift, darunter ein Satz (Prototyp: alle
  // Karten mit <div class="mid"><p class="h xl a1">…</p><p class="s a2">…</p></div>).
  import Bg from './Bg.svelte'
  import Rich from './Rich.svelte'
  import type { BackdropDef } from './backdrop'

  let {
    bg,
    title,
    text = [],
    floating = false,
    peek = false,
  }: {
    bg: BackdropDef
    title: string
    text?: string[] // jedes zweite Stück fett
    floating?: boolean // schwebende Symbole (Sound-Status)
    peek?: boolean // Sammelkarte schaut unten hervor (Künstler)
  } = $props()

  const FLOAT: [string, number, number][] = [
    ['💖', 8, 10],
    ['🎲', 62, 6],
    ['🔭', 66, 26],
    ['🍀', 6, 70],
    ['🍒', 64, 72],
    ['🧪', 30, 82],
  ]
</script>

<Bg def={bg} />
{#if floating}
  {#each FLOAT as [e, x, y], i (e)}
    <span class="fl" style="left:{x}%;top:{y}%;animation-delay:{-i * 0.7}s">{e}</span>
  {/each}
{/if}
<div class="mid">
  <p class="h xl a1">{title}</p>
  {#if text.length}<p class="s a2"><Rich parts={text} /></p>{/if}
</div>
{#if peek}<div class="peek"></div>{/if}
