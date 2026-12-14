<script lang="ts">
  // Siegertreppchen der Top-Künstler (Prototyp: "24-28 artists", letzte Karte)
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { glow } from './backdrop'

  let { artists }: { artists: { name: string; image: string | null }[] } = $props()

  const DELAY = [1.5, 1.1, 0.8, 0.5, 0.3]
  const top = $derived([1, 0, 2].filter((i) => artists[i]))
  const low = $derived([3, 4].filter((i) => artists[i]))
</script>

{#snippet pd(i: number)}
  {@const a = artists[i]}
  <div class="pd r{i + 1}" style="animation-delay:{DELAY[i]}s">
    <div class="pr"><Cover image={a.image} name={a.name} round /><em>{i + 1}</em></div>
    <b>{a.name}</b>
  </div>
{/snippet}

<Bg def={glow('#3b2fa8')} />
<div class="mid">
  <p class="h a1">Deine Top-Künstler</p>
  <div class="podium">
    {#each top as i (i)}{@render pd(i)}{/each}
  </div>
  {#if low.length}
    <div class="podium lo">
      {#each low as i (i)}{@render pd(i)}{/each}
    </div>
  {/if}
</div>
